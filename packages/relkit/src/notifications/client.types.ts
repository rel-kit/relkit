/**
 * What `context.notifications.<service>.<word>` offers a handler (design D6): `send`, typed by the
 * notification's input, and by whether one user or several are told.
 */
import type { InferInput, StandardSchemaV1 } from "../schema/index.js";

/** What became of a notification for one user.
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
    /** `"queued"` for the user's devices, `"off"`, or `"noDevice"` when the user has none. */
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
  /** The language to write in; the service's `defaultLocale` when left out. */
  readonly locale?: string;
}

/** The client of one notification that is sent to users.
 * @example const send = (client: NotificationClient<{ orderId: string }>) => client.send({ to: "user_1", input: { orderId: "ord_1042" } });
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationClient<Input> {
  /**
   * Tells one user, or several, in the caller's transaction when it has one.
   * @param options - Who is told, the input, and optionally a key and a language.
   * @returns The receipt; for a list, one per user in the order given.
   */
  send<const To extends string | readonly string[]>(
    options: NotificationSendOptions<Input, To>,
  ): Promise<To extends string ? NotificationReceipt : readonly NotificationReceipt[]>;
}

/** The client of a notification descriptor. A broadcast has no `send` to users.
 * @example const client: NotificationClientFor<typeof orderShipped> = context.notifications.orders.orderShipped;
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationClientFor<Descriptor> = Descriptor extends { readonly broadcast: true }
  ? {}
  : Descriptor extends { readonly input: infer Schema extends StandardSchemaV1 }
    ? NotificationClient<InferInput<Schema>>
    : never;
