/** The notification hooks over the service's own types, with and without each route. */
import {
  useNotificationPreferences,
  useNotifications,
  type NotificationCreated,
} from "@relkit/client/react";
import type { ApiRoute, ClientRouteContract } from "@relkit/client";
import type { NotificationsExport } from "relkit/notifications";
import type { StandardSchemaV1 } from "relkit/schema";
import type { ImportedMemberOf } from "relkit/services";

type Member<Word extends string> = Extract<
  ImportedMemberOf<NotificationsExport, `function:${Word}`>,
  { readonly input: StandardSchemaV1; readonly output: StandardSchemaV1 }
>;

/** A route as the generated client registry types it: JSON of the function's input and output. */
type Route<Word extends string, Operation extends "query" | "mutation"> = ApiRoute<
  ClientRouteContract<
    StandardSchemaV1.InferInput<Member<Word>["input"]>,
    StandardSchemaV1.InferOutput<Member<Word>["output"]>,
    { readonly code: "UNAUTHORIZED"; readonly status: 401 }
  > & { readonly operation: Operation }
>;

declare const api: {
  readonly notifications: {
    readonly listInbox: Route<"listInbox", "query">;
    readonly getSummary: Route<"getSummary", "query">;
    readonly markSeen: Route<"markSeen", "mutation">;
    readonly markRead: Route<"markRead", "mutation">;
    readonly archive: Route<"archive", "mutation">;
    readonly getPreferences: Route<"getPreferences", "query">;
    readonly setPreference: Route<"setPreference", "mutation">;
  };
  readonly reading: {
    readonly listInbox: Route<"listInbox", "query">;
    readonly getSummary: Route<"getSummary", "query">;
  };
  readonly listOnly: { readonly listInbox: Route<"listInbox", "query"> };
  readonly byPost: {
    readonly listInbox: Route<"listInbox", "mutation">;
    readonly getSummary: Route<"getSummary", "query">;
  };
};

export function Inbox(): void {
  const inbox = useNotifications(api.notifications, {
    filter: "unread",
    onCreated: ({ title }: NotificationCreated) => title.toUpperCase(),
  });
  const title: string | undefined = inbox.items[0]?.title;
  void [title, inbox.markSeen(), inbox.markRead("id", "other"), inbox.markAllRead()];
  void inbox.archive("id");
  if (inbox.error?.code === "UNAUTHORIZED") inbox.error.status satisfies 401;

  // @ts-expect-error a filter is one of three
  useNotifications(api.notifications, { filter: "read" });
}

export function Readings(): void {
  const inbox = useNotifications(api.reading);
  void inbox.items;
  // @ts-expect-error the application mounted no route for markRead
  void inbox.markRead;
  // @ts-expect-error the application mounted no route for archive
  void inbox.archive;
}

/** The names of the routes a type error would name. */
type Missing<Needed, Service> = Exclude<keyof Needed, keyof Service>;
type InboxNeeds = Parameters<typeof useNotifications>[0];
type PreferenceNeeds = Parameters<typeof useNotificationPreferences>[0];
"getSummary" satisfies Missing<InboxNeeds, typeof api.listOnly>;
"setPreference" satisfies Missing<PreferenceNeeds, typeof api.listOnly>;

export function Broken(): void {
  // @ts-expect-error getSummary has no route
  useNotifications(api.listOnly);
  // @ts-expect-error listInbox is mounted as a mutation: its route lacks `operation: "query"`
  useNotifications(api.byPost);
  // @ts-expect-error neither getPreferences nor setPreference has a route
  useNotificationPreferences(api.reading);
}

export function Preferences(): void {
  const { notifications, set, error } = useNotificationPreferences(api.notifications);
  void set(notifications[0]?.notification ?? "", "push", false);
  void error?.code;
  // @ts-expect-error a channel is the inbox or push
  void set("orders.orderShipped", "email", false);
}
