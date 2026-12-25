"use client";
/** Sends the user's marks and shows them until the server's own rows do. */

import {
  hashKey,
  notifyManager,
  useMutationState,
  type InfiniteData,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { useMemo } from "react";
import type { ApiMutationRoute } from "../api.types.js";
import { useRouteMutation } from "./finite-hooks.js";
import { changedCounts, changedItem, type InboxChange } from "./notifications-changes.js";
import { useOwnFailure } from "./notifications-failure.js";
import type { InboxReads } from "./notifications-reads.js";
import type { InboxPage, InboxSummary } from "./notifications.types.js";

type Mark = "markSeen" | "markRead" | "archive";

/** The mutation routes of the service. Types keep a caller from using one that is not mounted. */
export type InboxMarkRoutes = Readonly<Record<Mark, ApiMutationRoute>>;

/** Where the cache keeps one user's inbox, and how it is read again. */
export interface InboxCache {
  readonly queryClient: QueryClient;
  readonly list: QueryKey;
  readonly summary: QueryKey;
  readonly reads: InboxReads;
}

/** The marks of one inbox. */
export interface InboxMarks {
  /** Marks on their way to the server. */
  readonly changes: readonly InboxChange[];
  /** Whose inbox it is, as a key of the cache. */
  readonly inbox: string | undefined;
  readonly actions: {
    readonly markSeen: () => Promise<void>;
    readonly markRead: (...ids: readonly string[]) => Promise<void>;
    readonly markAllRead: () => Promise<void>;
    readonly archive: (...ids: readonly string[]) => Promise<void>;
  };
  /** Why this user's last mark failed, or null. */
  readonly error: unknown;
}

const kinds: Readonly<Record<Mark, InboxChange["kind"]>> = {
  markSeen: "seen",
  markRead: "read",
  archive: "archive",
};

/**
 * Marks rows of one inbox. A mark counts from the call until the rows are read again, so one that
 * fails goes away without touching the others.
 * @param routes - The service's member of `api`.
 * @param cache - The signed-in user's inbox, or undefined before the client is ready.
 * @returns The marks on their way, the actions and the last failure.
 */
export function useInboxMarks(routes: InboxMarkRoutes, cache: InboxCache | undefined): InboxMarks {
  const inbox = cache === undefined ? undefined : hashKey(cache.list);
  const { attempt, error } = useOwnFailure(inbox);
  const pending = useMutationState({
    filters: {
      status: "pending",
      predicate: ({ options }) => inbox !== undefined && options.meta?.inbox === inbox,
    },
    select: ({ options, state }) => ({
      inbox: options.meta?.inbox,
      change: changeOf(options.meta?.mark as Mark, state.variables, state.submittedAt),
    }),
  });
  // The result follows a change of user only at the next mutation.
  const changes = useMemo(
    () => pending.filter((mark) => mark.inbox === inbox).map(({ change }) => change),
    [pending, inbox],
  );
  const optionsOf = (mark: Mark) => ({
    meta: { inbox, mark },
    onSuccess: async (_output: unknown, input: unknown): Promise<void> => {
      if (cache === undefined) return;
      confirm(cache, changeOf(mark, input, Date.now()));
      await cache.reads.refresh();
    },
    onError: () => void cache?.reads.refresh(),
  });
  const { mutateAsync: seen } = useRouteMutation(routes.markSeen, optionsOf("markSeen"));
  const { mutateAsync: read } = useRouteMutation(routes.markRead, optionsOf("markRead"));
  const { mutateAsync: archive } = useRouteMutation(routes.archive, optionsOf("archive"));

  const actions = useMemo<InboxMarks["actions"]>(
    () => ({
      markSeen: () => attempt(() => seen({})),
      markRead: async (...ids) => {
        if (ids.length > 0) await attempt(() => read({ ids }));
      },
      markAllRead: () => attempt(() => read({ all: true })),
      archive: async (...ids) => {
        if (ids.length > 0) await attempt(() => archive({ ids }));
      },
    }),
    [attempt, seen, read, archive],
  );
  return { changes, inbox, actions, error };
}

function changeOf(mark: Mark, input: unknown, time: number): InboxChange {
  const { ids } = input as { readonly ids?: readonly string[] };
  return {
    kind: kinds[mark],
    at: new Date(time).toISOString(),
    ...(ids === undefined ? {} : { ids }),
  };
}

/** Writes an accepted mark into the cache, which keeps it when the next read fails. */
function confirm({ queryClient, list, summary }: InboxCache, change: InboxChange): void {
  const pages = queryClient
    .getQueriesData<Partial<InfiniteData<InboxPage>>>({ queryKey: list })
    .flatMap(([, data]) => data?.pages ?? []);
  const known = new Map(pages.flatMap(({ items }) => items).map((item) => [item.id, item]));

  notifyManager.batch(() => {
    queryClient.setQueriesData<InboxSummary>(
      { queryKey: summary },
      (counts) => counts && { ...counts, ...changedCounts(counts, [...known.values()], [change]) },
    );
    queryClient.setQueriesData<Partial<InfiniteData<InboxPage>>>({ queryKey: list }, (data) =>
      // A single read of the route, by the application itself, has no pages.
      data?.pages === undefined
        ? data
        : {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => changedItem(item, [change])),
            })),
          },
    );
  });
}
