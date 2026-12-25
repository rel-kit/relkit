/**
 * What the bridge answers the Notifications page: the types of `relkit/inspector-api`, which this
 * application may not import. `tests/types/inspector-notifications.ts` fails when the two differ.
 */
import type { JsonValue } from "relkit/contracts";

/** Where the push of a notification goes: through its entry, or to the local outbox of `relkit dev`;
 * `none` where the application has no entry and no outbox, so that nothing is sent.
 */
export type InspectorPushDestination = "entry" | "outbox" | "none";

/** The push of a notification, as its file and the application's configuration say. */
export interface InspectorNotificationPush {
  readonly destination: InspectorPushDestination;
  /** The key of its entry in `providers.push`; null without one. */
  readonly entry: string | null;
  /** The adapter of the entry, such as `fcm`. */
  readonly adapter: string | null;
  /** How long it waits, such as `2 minutes`; null when it leaves at once. */
  readonly after: string | null;
  /** What drops it while it waits. */
  readonly unless: "seen" | "read" | null;
  /** How long it is worth delivering, such as `1 day`. */
  readonly ttl: string | null;
}

/** One notification of the application, as its authority knows it. */
export interface InspectorNotification {
  /** Its ID in the graph, such as `orders.orderShipped`. */
  readonly id: string;
  /** A broadcast can be previewed, and has no test send. */
  readonly broadcast: boolean;
  readonly channels: readonly ("inbox" | "push")[];
  /** `optOut` when the user may turn each channel off. */
  readonly preference: "required" | "optIn" | "optOut";
  readonly urgency: "passive" | "active" | "timeSensitive";
  /** The input fields the action history hides. */
  readonly sensitiveFields: readonly string[];
  /** The languages a preview can be written in. */
  readonly locales: readonly string[];
  readonly defaultLocale: string;
  /** Null when it is not pushed. */
  readonly push: InspectorNotificationPush | null;
}

/** What `GET /runtime/notifications/:id` answers under `notification`. The graph's own answers leave
 * out fields such as `body`, so a form is built from this input.
 */
export interface InspectorNotificationDetail extends InspectorNotification {
  /** The JSON Schema of the input, with every field. */
  readonly input: JsonValue;
  /** The example inputs, in the order of the file. */
  readonly examples: readonly { readonly name: string; readonly input: JsonValue }[];
}

/** The text of a notification on one channel. */
export interface InspectorNotificationText {
  readonly title: string;
  readonly body: string | null;
  /** As `content` wrote it: a path of the application, or an `https:` address. */
  readonly url: string | null;
  readonly imageUrl: string | null;
  readonly data: Readonly<Record<string, string>>;
}

/** The push of a preview: its text, and the options worked out from the input. */
export interface InspectorPushPreview extends InspectorNotificationText {
  readonly urgency: InspectorNotification["urgency"];
  readonly collapseKey: string | null;
  /** The provider's own fields, without those named like a secret. */
  readonly provider: JsonValue;
}

/** What `notification.preview` answers under `preview`. A channel it does not use is null. */
export interface InspectorNotificationPreview {
  /** The language it is written in. */
  readonly locale: string;
  readonly inbox: InspectorNotificationText | null;
  readonly push: InspectorPushPreview | null;
}

/** What `notification.send` answers under `sent`: what became of each channel for the user. */
export interface InspectorNotificationSent {
  /** The ID its deliveries name as `itemId`. */
  readonly id: string;
  /** `off` when the notification does not use the inbox, or the user turned it off. */
  readonly inbox: "stored" | "off";
  /** `noDevice` when the user has no device; the outbox keeps the push all the same. */
  readonly push: "queued" | "off" | "noDevice";
}

/** One push of the local outbox. `audience` is that of a broadcast, whose `userId` is null. */
export interface InspectorOutboxPush {
  /** The ID of the delivery. */
  readonly id: string;
  readonly notification: string;
  /** The entry it would go through, or null without a push entry. */
  readonly entry: string | null;
  readonly userId: string | null;
  readonly audience: { readonly group: string } | { readonly provider: unknown } | null;
  /** The device it would reach; null for a provider that holds the devices, and without one. */
  readonly device: { readonly id: string; readonly platform: "web" | "ios" | "android" } | null;
  /** True when the user has no device, so that nothing would be sent in production. */
  readonly noDevice: boolean;
  readonly title: string;
  readonly body?: string;
  readonly url?: string;
  readonly imageUrl?: string;
  readonly data: Readonly<Record<string, string>>;
  readonly urgency: InspectorNotification["urgency"];
  readonly collapseKey?: string;
  readonly ttlSeconds: number;
  readonly provider?: unknown;
  /** ISO 8601 time the outbox stored the push. */
  readonly createdAt: string;
}

/** What the outbox read answers under `outbox`: the newest 200 pushes, oldest first, or why there
 * are none.
 */
export interface InspectorPushOutbox {
  readonly available: boolean;
  /** Why there is no outbox, when `available` is false. */
  readonly reason?: string;
  readonly pushes: readonly InspectorOutboxPush[];
}

/** One call to a push provider. */
export interface InspectorNotificationDelivery {
  readonly id: string;
  /** A push, a member that joins or leaves a group, a user to forget, or a push to stop. */
  readonly kind: "push" | "join" | "leave" | "forget" | "cancel";
  readonly state: "pending" | "sending" | "sent" | "skipped" | "expired" | "failed" | "cancelled";
  /** The calls made so far. */
  readonly attempts: number;
  /** The provider's reason or RelKit's, without the values of the user; null after a success. */
  readonly lastError: string | null;
  /** The notification of a push; null for a call about a group or a user, and once the
   * notification was removed. A push whose notification is gone, as after `cancel`, is only in the
   * list of all calls: nothing in it says any more which one it was. */
  readonly notification: string | null;
  /** The ID `notification.send` answered. */
  readonly itemId: string | null;
  /** The key of the entry in `providers.push`; null for the local outbox without an entry. */
  readonly entry: string | null;
  /** Null for a broadcast. */
  readonly userId: string | null;
  /** The audience of a broadcast; null for every other call, and once the call has ended, since
   * the row then forgets its receiver. */
  readonly to: { readonly group: string } | { readonly provider: JsonValue } | null;
  /** The group of a `join` or a `leave` that has not ended. */
  readonly group: string | null;
  /** The device it is for, of a push or of a call about a group that has not ended. `lastSeenAt` is
   * null once the device is gone. */
  readonly device: {
    readonly adapter: string;
    readonly platform: "web" | "ios" | "android";
    readonly lastSeenAt: string | null;
  } | null;
  /** ISO 8601 times. `nextAt` is when a pending call is due. */
  readonly createdAt: string;
  readonly nextAt: string | null;
  readonly finishedAt: string | null;
}

/** What the deliveries read answers under `deliveries`: the newest first, or why there are none. */
export interface InspectorNotificationDeliveries {
  readonly available: boolean;
  /** Why they cannot be read, when `available` is false. */
  readonly reason?: string;
  readonly deliveries: readonly InspectorNotificationDelivery[];
}
