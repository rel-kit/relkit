"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { PushClient } from "relkit/notifications/provider";
import { apiRoutePath, callRoute } from "../api.js";
import type { ApiMutationRoute } from "../api.types.js";
import { useRelkitClient } from "./context.js";
import { isPage } from "./push-browser.js";
import { noPush, PushController } from "./push-controller.js";
import type { PushRoutes, UsePushOptions, UsePushResult } from "./push.types.js";
export { RelkitPushError } from "./push-error.js";
export type {
  DevicePushRoutes,
  PushRoutes,
  UsePushOptions,
  UsePushResult,
  UserPushRoutes,
} from "./push.types.js";
export type { ReceivedPush } from "relkit/notifications/provider";

/**
 * A provider may start another client with each session, exactly when somebody signs out. So the
 * pushes belong to the page, by the adapter, and to the client for an adapter made in a component.
 */
const controllers = new WeakMap<QueryClient | PushClient, Map<string, PushController>>();

/**
 * Turns this browser's pushes on and off for the signed-in user, and keeps them right: it registers
 * again on each page load, for a new address and for the next user, and takes the registration back
 * after a sign-out. For that it has to be mounted after the sign-out too, as in the root layout.
 * Components with the same service and adapter share one state. Create the adapter once, outside the
 * component, so that this state also outlives a provider that starts anew with each session.
 * @typeParam Adapter - The adapter's browser half.
 * @typeParam Service - The notifications service's member of `api`.
 * @param service - The service, such as `api.notifications`. A missing route the adapter needs is a
 * type error that names it.
 * @param adapter - The adapter's browser half, such as `fcmWeb({ firebaseConfig, vapidKey })`.
 * @param options - What to call for a push that arrives while the page is open.
 * @returns The permission, whether pushes are on, and the actions.
 * @throws Error when called outside `RelkitClientProvider`.
 * @example
 * const firebase = fcmWeb({ firebaseConfig, vapidKey }); // outside the component
 * const push = usePush(api.notifications, firebase);
 * const button = { onClick: push.enable, disabled: push.permission === "unsupported" };
 * @experimental Notifications are Labs and can change in any release.
 */
export function usePush<Adapter extends PushClient, Service extends PushRoutes<Adapter>>(
  service: Service,
  adapter: Adapter,
  options: UsePushOptions = {},
): UsePushResult<Service> {
  const { baseUrl, client, queryClient, identity, identityKey, status } = useRelkitClient();
  const routes = service as unknown as Readonly<Record<string, ApiMutationRoute>>;
  const anyRoute = adapter.targets === "device" ? "registerDevice" : "getPushIdentity";
  const serviceName = apiRoutePath(routes[anyRoute]!).slice(0, -1).join(".");
  const connection = adapter.targets === "user" ? (adapter.connection ?? "") : "";
  const name = `${baseUrl} ${serviceName}:${adapter.adapter}:${connection}`;
  const push = controllerOf(queryClient, name, adapter);
  const state = useSyncExternalStore(push.listen, push.state, () => noPush);

  useEffect(() => {
    push.connect({
      identityKey,
      identity,
      status,
      call: (route, input) => callRoute(client, apiRoutePath(routes[route]!), input),
    });
  }, [push, client, identity, identityKey, status, routes]);

  const onMessage = useRef(options.onMessage);
  useLayoutEffect(() => {
    onMessage.current = options.onMessage;
  }, [options.onMessage]);
  useEffect(() => push.read((received) => onMessage.current?.(received)), [push]);

  // The state of the user before must not show, not for the one render before the effect.
  const isOwn =
    state.identityKey === identityKey && state.identityScope === identity?.identityScope;
  return useMemo(
    () =>
      ({
        permission: state.permission,
        enabled: isOwn && state.enabled,
        enable: push.enable,
        disable: push.disable,
        error: isOwn ? state.error : null,
      }) as UsePushResult<Service>,
    [push, state, isOwn],
  );
}

/** Finds the pushes of one adapter in this page, or starts them. */
function controllerOf(queryClient: QueryClient, name: string, adapter: PushClient): PushController {
  const known =
    controllers.get(queryClient)?.get(name) ??
    controllers.get(adapter)?.get(name) ??
    new PushController(name, adapter);
  // A server renders for many users with one adapter, and keeps nothing.
  if (!isPage()) return known;
  for (const owner of [queryClient, adapter])
    controllers.set(owner, (controllers.get(owner) ?? new Map()).set(name, known));
  return known;
}
