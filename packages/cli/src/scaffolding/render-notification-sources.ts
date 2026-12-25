/**
 * The sources `relkit add notification` writes (Labs): the descriptor, the service without options
 * and the routes that `useNotifications`, `useNotificationPreferences` and `usePush` take. The
 * functions that take a user from their input are for handlers, so none of them has a route here.
 */

import type { RouteMethod } from "create-relkit/add-types";
import { idLine } from "./domain-artifact.js";
import type { DomainArtifact } from "./domain-planning.types.js";
import { serviceRouteSource } from "./render-route-sources.js";

/** One route file: its path under the service's, and the function each method calls. */
interface NotificationRoute {
  readonly path: string;
  readonly functions: Readonly<Partial<Record<RouteMethod, string>>>;
}

/** The routes of the inbox, the choices and the devices (design D7). */
const ROUTES: readonly NotificationRoute[] = [
  { path: "", functions: { GET: "listInbox" } },
  { path: "/summary", functions: { GET: "getSummary" } },
  { path: "/seen", functions: { POST: "markSeen" } },
  { path: "/read", functions: { POST: "markRead" } },
  { path: "/archive", functions: { POST: "archive" } },
  { path: "/preferences", functions: { GET: "getPreferences", PUT: "setPreference" } },
  { path: "/devices", functions: { POST: "registerDevice" } },
  { path: "/devices/:installationId", functions: { DELETE: "unregisterDevice" } },
];

/** The function that proves to a push provider who the caller is. */
export const IDENTITY_FUNCTION = "getPushIdentity";

/** A route file to write: its URL path and its source. */
export interface NotificationRouteFile {
  readonly path: string;
  readonly source: string;
}

/**
 * Renders the routes of the notifications service.
 * @param folder - The service's folder, which the paths begin with.
 * @param service - The service's name, which the functions begin with.
 * @returns The route files, each with its URL path.
 * @example notificationRoutes("notifications", "notifications")[0]?.path; // "/notifications"
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationRoutes(
  folder: string,
  service: string,
): readonly NotificationRouteFile[] {
  return ROUTES.map((route) => routeFile(folder, service, route));
}

/**
 * Renders the route of `getPushIdentity`, for an adapter whose browser half signs in with a token.
 * @param folder - The service's folder.
 * @param service - The service's name.
 * @returns The route file.
 * @example pushIdentityRoute("notifications", "notifications").path; // "/notifications/push/identity"
 * @experimental Notifications are Labs and can change in any release.
 */
export function pushIdentityRoute(folder: string, service: string): NotificationRouteFile {
  const functions = { POST: IDENTITY_FUNCTION };
  return routeFile(folder, service, { path: "/push/identity", functions });
}

/**
 * Renders the service file.
 * @param binding - The service's name, its export.
 * @returns The source of the service without options.
 * @example notificationsServiceSource("notifications");
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationsServiceSource(binding: string): string {
  return `import { defineNotificationsService } from "relkit/notifications";

export const ${binding} = defineNotificationsService();
`;
}

/**
 * Renders a notification descriptor.
 * @param artifact - Its ID, binding and path.
 * @param push - Whether it is pushed to devices too.
 * @returns The source of `notifications/<name>.notification.ts`.
 * @example notificationDescriptorSource(artifact, false);
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationDescriptorSource(artifact: DomainArtifact, push: boolean): string {
  return `import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const ${artifact.binding} = defineNotification({${idLine(artifact)}
  input: s.object({ name: s.string() }),
  content: ({ name }) => ({
    title: \`Hello, \${name}\`,
    body: "RelKit scaffolded this notification. Edit it in this file.",
  }),${push ? "\n  channels: { push: true }," : ""}
});
`;
}

/** Renders one route file; what a GET answers, the client's hooks read as a query. */
function routeFile(
  folder: string,
  service: string,
  { path, functions }: NotificationRoute,
): NotificationRouteFile {
  const named = Object.fromEntries(
    Object.entries(functions).map(([method, word]) => [method, `${service}.${word}`]),
  );

  return { path: `/${folder}${path}`, source: serviceRouteSource(named, ["GET"]) };
}
