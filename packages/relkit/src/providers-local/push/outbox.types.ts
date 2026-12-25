import type { DevicePlatform, PushMessage } from "../../notifications/provider.types.js";

/** One push the local outbox stored.
 * @example const record: OutboxPush = (await outbox.sent())[0];
 * @experimental Notifications are Labs and can change in any release.
 */
export interface OutboxPush {
  /** The ID of the delivery. */
  readonly id: string;
  /** The notification's name, such as `orders.orderShipped`. */
  readonly notification: string;
  /** The entry it would go through, or null without a push entry. */
  readonly entry: string | null;
  /** The user it is for; null for a broadcast. */
  readonly userId: string | null;
  /** The audience a broadcast is for, as `to` of `send` named it; null for every other push. */
  readonly audience: { readonly group: string } | { readonly provider: unknown } | null;
  /** The device it would reach; null for a provider that holds the devices, and without one. */
  readonly device: { readonly id: string; readonly platform: DevicePlatform } | null;
  /** True when the user has no device, so that nothing would be sent in production. */
  readonly noDevice: boolean;
  readonly title: string;
  readonly body?: string;
  /** The address as `content` wrote it. */
  readonly url?: string;
  /** The text in the other languages, for a provider that picks the one of each user. */
  readonly localized?: PushMessage["localized"];
  readonly imageUrl?: string;
  readonly data: Readonly<Record<string, string>>;
  readonly urgency: PushMessage["urgency"];
  readonly collapseKey?: string;
  readonly ttlSeconds: number;
  /** The provider's own fields the notification sets. */
  readonly provider?: unknown;
  /** ISO 8601 time the outbox stored the push. */
  readonly createdAt: string;
}

/** The local outbox of pushes: it stores each one and sends none.
 * @example const outbox = createLocalPushOutbox(); await outbox.sent();
 * @experimental Notifications are Labs and can change in any release.
 */
export interface LocalPushOutbox {
  /** Stores one push, and returns the ID a provider would give. */
  store(
    push: {
      readonly message: PushMessage<unknown>;
      readonly target:
        | { readonly kind: "device"; readonly platform: DevicePlatform }
        | { readonly kind: "user" }
        | {
            readonly kind: "audience";
            readonly audience: { readonly group: string } | { readonly provider: unknown };
          }
        | undefined;
      readonly userId: string;
      readonly deviceId: string | null;
    },
    entry: string | undefined,
  ): Promise<string>;
  /** Every stored push, oldest first. */
  sent(): Promise<readonly OutboxPush[]>;
  /** Removes every stored push. */
  clear(): Promise<void>;
}
