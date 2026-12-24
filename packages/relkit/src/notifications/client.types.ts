/**
 * What `context.notifications.<service>.<word>` offers a handler (design D6 and D26): `send`, typed by
 * the notification's input and by who is told, and `cancel`.
 */
import type { InferInput, StandardSchemaV1 } from "../schema/index.js";
import type { BroadcastAudience } from "./push-options.types.js";

export type { BroadcastAudience } from "./push-options.types.js";

/** What became of a notification for one user, or for the audience of a broadcast.
 * @example const stored = (receipt: NotificationReceipt): boolean => receipt.channels.inbox === "stored";
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationReceipt {
  /** The notification's ID; the first one's when the key was used before. */
  readonly id: string;
  /** Whether the user was sent this notification under the same `idempotencyKey` before. */
  readonly duplicate: boolean;
  /** What each channel did. */
  readonly channels: {
    /** `"stored"` in the user's inbox, or `"off"` for this notification or this user. */
    readonly inbox: "stored" | "off";
    /** `"queued"` for the user's devices, which says that it is stored and not that a device got
     * it; `"off"`; or `"noDevice"` when the user has none. */
    readonly push: "queued" | "off" | "noDevice";
  };
}

/** The options of `send`.
 * @example const options: NotificationSendOptions<{ orderId: string }> = { to: "user_1", input: { orderId: "ord_1042" } };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationSendOptions<
  Input,
  To extends string | readonly string[] = string | readonly string[],
> {
  /** The ID of a user, or of 1 to 500 users; a repeated one counts once. */
  readonly to: To;
  /** What the notification is about, checked against its schema. */
  readonly input: Input;
  /** Sends once per user for one key, such as an event's `instanceId`. */
  readonly idempotencyKey?: string;
  /** The language to write in. When left out, a push has the language of its device and the inbox
   * that of the device the user was last seen on, where the service's `locales` list it, and
   * `defaultLocale` otherwise. */
  readonly locale?: string;
}

/** What became of a notification that was taken back.
 * @example const isGone = ({ inbox }: CancelReceipt): boolean => inbox === "removed";
 * @experimental Notifications are Labs and can change in any release.
 */
export interface CancelReceipt {
  /** The ID `cancel` got. */
  readonly id: string;
  /** Whether a row left the user's inbox. */
  readonly inbox: "removed" | "none";
  /** The pushes of the notification, by what can still be done about each. */
  readonly push: {
    /** They had not left, and leave no more. */
    readonly stopped: number;
    /** They had left, and the provider is asked to stop them. One a device already has stays. */
    readonly recalling: number;
    /** They had left through a provider that cannot stop one. */
    readonly sent: number;
  };
}

/** What the client of every notification can do.
 * @example const takeBack = (client: CancelClient, id: string) => client.cancel(id);
 * @experimental Notifications are Labs and can change in any release.
 */
export interface CancelClient {
  /**
   * Takes a notification back: its row leaves the inbox and its push does not leave any more, in the
   * caller's transaction when it has one.
   * @param id - The `id` of a receipt of this notification. An unknown one changes nothing.
   * @returns What was removed and stopped, and what had left already.
   */
  cancel(id: string): Promise<CancelReceipt>;
}

/** The client of one notification that is sent to users.
 * @example const send = (client: NotificationClient<{ orderId: string }>) => client.send({ to: "user_1", input: { orderId: "ord_1042" } });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationClient<Input> extends CancelClient {
  /**
   * Tells one user, or several, in the caller's transaction when it has one.
   * @param options - Who is told, the input, and optionally a key and a language.
   * @returns The receipt; for a list, one per user in the order given.
   */
  send<const To extends string | readonly string[]>(
    options: NotificationSendOptions<Input, To>,
  ): Promise<To extends string ? NotificationReceipt : readonly NotificationReceipt[]>;
}

/** The options of `send` of a broadcast.
 * @example const options: BroadcastSendOptions<{ slug: string }, { group: string }> = { to: { group: "staff" }, input: { slug: "release" } };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface BroadcastSendOptions<Input, Audience> {
  /** Who gets it: `{ group }`, one that `addToGroup` fills, or `{ provider }`, an audience the push
   * provider has itself, in its own names. */
  readonly to: Audience;
  /** What the notification is about, checked against its schema. */
  readonly input: Input;
  /** Sends once for one key, whoever is in the audience. */
  readonly idempotencyKey?: string;
  /** The language to write in; `defaultLocale` when left out. A provider that picks the language
   * of each user gets every language of the service's `locales` instead. */
  readonly locale?: string;
}

/** The client of one broadcast.
 * @example const send = (client: BroadcastClient<{ slug: string }, { group: string }>) => client.send({ to: { group: "staff" }, input: { slug: "release" } });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface BroadcastClient<Input, Audience> extends CancelClient {
  /**
   * Sends one push to an audience, in the caller's transaction when it has one.
   * @param options - The audience, the input, and optionally a key and a language.
   * @returns One receipt, whatever the size of the audience.
   */
  send(options: BroadcastSendOptions<Input, Audience>): Promise<NotificationReceipt>;
}

type ConnectionOf<Descriptor> = Descriptor extends {
  readonly channels: { readonly push?: { readonly profile?: infer Connection } };
}
  ? Extract<Connection, string>
  : never;

/** The client of a notification descriptor. A broadcast is sent to an audience of the entry it goes
 * through, and every other notification to users.
 * @example const client: NotificationClientFor<typeof orderShipped> = context.notifications.orders.orderShipped;
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationClientFor<Descriptor> = Descriptor extends {
  readonly input: infer Schema extends StandardSchemaV1;
}
  ? Descriptor extends { readonly broadcast: true }
    ? BroadcastClient<InferInput<Schema>, BroadcastAudience<ConnectionOf<Descriptor>>>
    : NotificationClient<InferInput<Schema>>
  : never;
