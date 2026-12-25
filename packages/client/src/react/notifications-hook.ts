"use client";

import { useCallback, useMemo, useRef } from "react";
import { apiRoutePath } from "../api.js";
import { useRelkitClient } from "./context.js";
import { useInfiniteRoute, useRoute } from "./finite-hooks.js";
import { relkitKey } from "./keys.js";
import { shownItems } from "./notifications-changes.js";
import { useInboxChannel } from "./notifications-channel.js";
import { useInboxCounts } from "./notifications-counts.js";
import { useInboxMarks, type InboxCache, type InboxMarkRoutes } from "./notifications-marks.js";
import { inboxReads } from "./notifications-reads.js";
import type {
  InboxItem,
  NotificationsRoutes,
  UseNotificationsOptions,
  UseNotificationsResult,
} from "./notifications.types.js";
export type {
  InboxItem,
  InboxPage,
  InboxSummary,
  NotificationCreated,
  NotificationsError,
  NotificationsRoutes,
  NotificationsState,
  UseNotificationsOptions,
  UseNotificationsResult,
} from "./notifications.types.js";

/** How often the inbox is read when the service has no live channel. */
const POLL_MS = 60_000;

/** Options that hold for every read, whatever the application's query defaults are. */
const reading = {
  staleTime: 0,
  refetchOnMount: "always",
  refetchOnWindowFocus: "always",
  refetchOnReconnect: "always",
  // Another user's rows must not stand in while the new ones load.
  placeholderData: () => undefined,
} as const;

const noItems: readonly InboxItem[] = [];
const noCounts = { unseen: 0, unread: 0 };

/**
 * Shows the signed-in user's inbox and keeps it current: it reads again after a live event, a
 * reconnect, a gap and a return to the window, and once a minute when the service has no channel.
 * Components that show the same inbox share its rows. A change of user empties it at once.
 * @typeParam Service - The notifications service's member of `api`.
 * @param service - The service, such as `api.notifications`. A missing `listInbox` or `getSummary`
 * route is a type error that names it; an action whose route is missing is not in the result.
 * @param options - The rows to list and what to call for a new one.
 * @returns The rows, the counts, paging and the marking actions.
 * @throws Error when called outside `RelkitClientProvider`.
 * @example
 * const inbox = useNotifications(api.notifications, { onCreated: ({ title }) => toast(title) });
 * @experimental Notifications are Labs and can change in any release.
 */
export function useNotifications<Service extends NotificationsRoutes>(
  service: Service,
  options: UseNotificationsOptions = {},
): UseNotificationsResult<Service> {
  const routes = service as unknown as NotificationsRoutes & InboxMarkRoutes;
  const { filter = "all", pageSize = 20, enabled = true } = options;
  const { identityKey } = useRelkitClient();
  const cache = useInboxCache(routes);

  const summary = useRoute(routes.getSummary, {
    ...reading,
    input: {},
    enabled,
    refetchInterval: ({ state }) => (state.data?.channel === null ? POLL_MS : false),
  });
  const list = useInfiniteRoute(routes.listInbox, {
    ...reading,
    input: (cursor: string | null) => ({
      filter,
      limit: pageSize,
      ...(cursor === null ? {} : { cursor }),
    }),
    initialPageParam: null as string | null,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    enabled,
    refetchInterval: summary.data?.channel === null ? POLL_MS : false,
  });
  const { changes, inbox, actions, error } = useInboxMarks(routes, cache);

  const refresh = useCallback(async () => (await cache?.reads.refresh()) ?? false, [cache]);
  const refetch = useCallback(async () => void (await refresh()), [refresh]);
  useInboxChannel(enabled ? summary.data : undefined, refresh, options.onCreated);

  const { fetchNextPage } = list;
  const loading = useRef<Promise<void>>(undefined);
  const loadMore = useCallback(async () => {
    loading.current ??= cache?.reads.run(() => fetchNextPage());
    await loading.current;
    loading.current = undefined;
  }, [cache, fetchNextPage]);

  const { data } = list;
  const items = useMemo(() => data?.pages.flatMap((page) => page.items) ?? noItems, [data]);
  const shown = useMemo(() => shownItems(items, changes, filter), [items, changes, filter]);
  const { unseen, unread } = useInboxCounts(
    { inbox, counts: summary.data ?? noCounts, items },
    changes,
    summary.isFetching || list.isFetching,
  );

  return {
    items: shown,
    unseen,
    unread,
    isLoading: enabled && identityKey !== null && list.isPending,
    hasMore: list.hasNextPage,
    isLoadingMore: list.isFetchingNextPage,
    loadMore,
    refetch,
    error: error ?? list.error ?? summary.error,
    ...actions,
  } as unknown as UseNotificationsResult<Service>;
}

/** Names the signed-in user's inbox in the query cache. */
function useInboxCache(routes: NotificationsRoutes): InboxCache | undefined {
  const { queryClient, scope } = useRelkitClient();
  const listName = apiRoutePath(routes.listInbox).join(".");
  const summaryName = apiRoutePath(routes.getSummary).join(".");

  return useMemo(() => {
    if (scope === undefined) return undefined;
    const list = relkitKey(scope, "query", listName).slice(0, -1);
    const summary = relkitKey(scope, "query", summaryName).slice(0, -1);
    return { queryClient, list, summary, reads: inboxReads(queryClient, [list, summary]) };
  }, [queryClient, scope, listName, summaryName]);
}
