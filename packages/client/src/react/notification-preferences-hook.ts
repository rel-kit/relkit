"use client";

import { hashKey, useMutationState, type Mutation } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { apiRoutePath } from "../api.js";
import type { RouteOutput } from "../api.types.js";
import { useRelkitClient } from "./context.js";
import { useRoute, useRouteMutation } from "./finite-hooks.js";
import { relkitKey } from "./keys.js";
import type {
  NotificationPreference,
  NotificationPreferencesRoutes,
  UseNotificationPreferencesResult,
} from "./notification-preferences.types.js";
import { useOwnFailure } from "./notifications-failure.js";
export type {
  NotificationChannelChoice,
  NotificationPreference,
  NotificationPreferencesRoutes,
  UseNotificationPreferencesResult,
} from "./notification-preferences.types.js";

/** The input of `setPreference`. */
interface Choice {
  readonly notification: string;
  readonly channel: keyof NotificationPreference["channels"];
  readonly enabled: boolean;
}

type Preferences = RouteOutput<NotificationPreferencesRoutes["getPreferences"]>;

const none: readonly NotificationPreference[] = [];

/**
 * Reads and changes what the signed-in user gets: every notification of the application with the
 * channels it uses. Changes are sent one after another, so the last one a user made stays.
 * @typeParam Service - The notifications service's member of `api`.
 * @param service - The service, such as `api.notifications`. A missing `getPreferences` or
 * `setPreference` route is a type error that names it.
 * @returns The notifications with the user's choices, and `set` to change one.
 * @throws Error when called outside `RelkitClientProvider`.
 * @example
 * const { notifications, set } = useNotificationPreferences(api.notifications);
 * const mute = () => set("orders.orderShipped", "push", false);
 * @experimental Notifications are Labs and can change in any release.
 */
export function useNotificationPreferences<Service extends NotificationPreferencesRoutes>(
  service: Service,
): UseNotificationPreferencesResult<Service> {
  const { queryClient, scope, identityKey } = useRelkitClient();
  const queryKey = useMemo(() => {
    const name = apiRoutePath(service.getPreferences).join(".");
    return scope === undefined ? undefined : relkitKey(scope, "query", name, {});
  }, [service, scope]);
  const owner = queryKey === undefined ? undefined : hashKey(queryKey);
  const isOwn = ({ options }: Mutation): boolean =>
    owner !== undefined && options.meta?.preferences === owner;

  const preferences = useRoute(service.getPreferences, {
    input: {},
    // Another user's choices must not stand in while the new ones load.
    placeholderData: () => undefined,
  });
  const pending = useMutationState({
    filters: { status: "pending", predicate: isOwn },
    select: ({ options, state }) => ({
      owner: options.meta?.preferences,
      choice: state.variables as Choice,
    }),
  });
  const { mutateAsync } = useRouteMutation(service.setPreference, {
    meta: { preferences: owner },
    ...(owner === undefined ? {} : { scope: { id: owner } }),
    onSuccess: (_output, choice) => {
      if (queryKey === undefined) return;
      queryClient.setQueryData<Preferences>(
        queryKey,
        (known) =>
          known && { ...known, notifications: chosen(known.notifications, choice as Choice) },
      );
    },
    onSettled: async () => {
      const isLast = queryClient.isMutating({ predicate: isOwn }) === 1;
      if (isLast && queryKey !== undefined) await queryClient.invalidateQueries({ queryKey });
    },
  });
  const { attempt, error } = useOwnFailure(owner);
  const set = useCallback(
    (notification: string, channel: Choice["channel"], enabled: boolean) =>
      attempt(() => mutateAsync({ notification, channel, enabled })),
    [attempt, mutateAsync],
  );
  const known = preferences.data?.notifications ?? none;
  const notifications = useMemo(() => {
    // The result follows a change of user only at the next mutation.
    const own = pending.filter((change) => change.owner === owner);
    return own.map(({ choice }) => choice).reduce(chosen, known);
  }, [known, pending, owner]);

  return {
    notifications,
    isLoading: identityKey !== null && preferences.isPending,
    set,
    error: (error ?? preferences.error) as UseNotificationPreferencesResult<Service>["error"],
  };
}

/** Applies one choice. A channel the notification does not use stays absent. */
function chosen(
  notifications: readonly NotificationPreference[],
  { notification, channel, enabled }: Choice,
): readonly NotificationPreference[] {
  return notifications.map((known) => {
    const before = known.channels[channel];
    if (known.notification !== notification || before === undefined) return known;
    return { ...known, channels: { ...known.channels, [channel]: { ...before, enabled } } };
  });
}
