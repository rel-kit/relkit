/** Where a device is reached: a registration token, or a Firebase installation ID.
 * @example const address: DeviceAddress = { kind: "token", token: "dQw4w9WgXcQ" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type DeviceAddress =
  | { readonly kind: "token"; readonly token: string }
  | { readonly kind: "fid"; readonly fid: string };

/** The kind of system a device runs.
 * @example const platform: DevicePlatform = "ios";
 * @experimental Notifications are Labs and can change in any release.
 */
export type DevicePlatform = "web" | "ios" | "android";

/** One receiver: a device RelKit knows the address of, or a user whose devices the provider holds.
 * An adapter gets the kind it declared as its `targets`.
 * @example const member: PushMember = { kind: "user", userId: "user_1" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushMember =
  | {
      readonly kind: "device";
      readonly address: DeviceAddress;
      readonly platform: DevicePlatform;
    }
  | { readonly kind: "user"; readonly userId: string };

/** Who one call of `send` reaches. An adapter gets an audience only when it declares `audiences`:
 * a group RelKit keeps at the provider, or one the provider has itself, typed by the adapter.
 * @example const target: PushTarget = { kind: "audience", audience: { group: "staff" } };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushTarget<Audience = never> =
  | PushMember
  | {
      readonly kind: "audience";
      readonly audience: { readonly group: string } | { readonly provider: Audience };
    };

/** A change `sync` carries to the provider: a member that joins or leaves a group, for an adapter
 * that declares `groups`, or a user to forget, for one that declares `forget`.
 * @example const change: PushChange = { kind: "forget", userId: "user_1" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushChange =
  | { readonly kind: "join" | "leave"; readonly group: string; readonly member: PushMember }
  | { readonly kind: "forget"; readonly userId: string };

/** A finished push: RelKit has validated the input, written the text and made the link absolute.
 * `Extras` is the adapter's own options.
 * @example const title = (message: PushMessage): string => message.title;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushMessage<Extras = never> {
  /** The delivery's ID, the same on every attempt. */
  readonly id: string;
  /** The first line. */
  readonly title: string;
  /** The text under the title. */
  readonly body?: string;
  /** The absolute address the push opens. */
  readonly url?: string;
  /** The address of a picture. */
  readonly imageUrl?: string;
  /** Values for the client; each one is a string. */
  readonly data: Readonly<Record<string, string>>;
  /** The notification's name, such as `orders.orderShipped`. */
  readonly notification: string;
  /** How soon it should be noticed. `"timeSensitive"` may break through a quiet mode. */
  readonly urgency: "passive" | "active" | "timeSensitive";
  /** Pushes with one key replace each other on a device. */
  readonly collapseKey?: string;
  /** How many seconds the push is still worth delivering. */
  readonly ttlSeconds: number;
  /** The locale `title` and `body` are written in, given beside `localized`. */
  readonly locale?: string;
  /** The text in every other language, by locale, for an adapter that declares `languages`. */
  readonly localized?: Readonly<Record<string, { readonly title: string; readonly body?: string }>>;
  /** Fields of the provider's own request, laid over the ones the adapter writes. */
  readonly provider?: Extras;
}

/** What an adapter's call gets beside its arguments.
 * @example const context: PushContext = { signal: AbortSignal.timeout(30_000), entry: "default", idempotencyKey: "dlv_1" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushContext {
  /** Aborts the provider request; RelKit aborts it when the call times out. An aborted call rejects or
   * answers `retry`, and RelKit makes it again. */
  readonly signal: AbortSignal;
  /** The key of the `providers.push` entry, such as `default`. */
  readonly entry: string;
  /** The same on every attempt of one delivery, for a provider that drops repeats. */
  readonly idempotencyKey: string;
}

/** What the provider made of a call. It is a value and not an error, since a provider can report a
 * dead device inside a successful answer. An adapter that throws is called again, as for `retry`.
 *
 * - `accepted`: the provider has it, with its ID when it gives one.
 * - `gone`: the address no longer exists, and RelKit removes the device.
 * - `retry`: the provider is busy or down; RelKit waits at least `retryAfterMs`.
 * - `refused`: it will never be accepted, because of this message or because of the connection.
 *   The scope `connection` rests every push of the entry for five minutes, so give it only for an
 *   answer that no message, device or user can cause, such as a wrong key.
 * @example const result: PushResult = { status: "retry", reason: "429", retryAfterMs: 5_000 };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushResult =
  | { readonly status: "accepted"; readonly id?: string }
  | { readonly status: "gone"; readonly reason: string }
  | { readonly status: "retry"; readonly reason: string; readonly retryAfterMs?: number }
  | {
      readonly status: "refused";
      readonly scope: "message" | "connection";
      readonly reason: string;
    };

/** The proof `identify` signs, which a browser shows the provider.
 * @example const identity: PushIdentity = { token: "eyJhbGciOi", expiresAt: new Date() };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushIdentity {
  /** The signed token. */
  readonly token: string;
  /** When the provider stops accepting it. */
  readonly expiresAt: Date;
}

/** What every push adapter implements. Only `send` is required; RelKit calls each other operation
 * only on an adapter that declares it with `definePushBehavior`.
 * @example const provider: PushProvider = { send: async (message) => ({ status: "accepted", id: message.id }) };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushProvider<Extras = never, Audience = never> {
  /** Hands one message for one target to the provider. */
  send(
    message: PushMessage<Extras>,
    target: PushTarget<Audience>,
    context: PushContext,
  ): Promise<PushResult>;
  /** Carries a group change or a removed user to the provider. Declared as `groups: true` or
   * `forget: true`. */
  sync?(change: PushChange, context: PushContext): Promise<PushResult>;
  /** Stops a message the provider still holds, by the ID it gave. Declared as `cancel: true`. */
  cancel?(id: string, context: PushContext): Promise<PushResult>;
  /** Signs the proof a browser shows the provider. Declared as `identity: true`. */
  identify?(userId: string, context: PushContext): Promise<PushIdentity>;
}

/** What an adapter can do beyond one message to one target. Each is left out when it cannot.
 * @example const abilities: PushAbilities = { audiences: { maxBytes: 1500 }, groups: true };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushAbilities = {
  /** A message to an audience, and how many bytes such a message may have. `addressFields` names the
   * fields of the provider's own audience that hold addresses of single devices: the Inspector shows
   * `[REDACTED]` in their place. */
  readonly audiences?: {
    readonly maxBytes: number;
    readonly addressFields?: readonly string[];
  };
  /** Groups kept at the provider. Needs the operation `sync`. */
  readonly groups?: true;
  /** One message with its text in several languages, given as `localized`. */
  readonly languages?: true;
  /** Stopping a message the provider holds. Needs the operation `cancel`. */
  readonly cancel?: true;
  /** Removing a user from the provider. Needs the operation `sync`. */
  readonly forget?: true;
  /** A signed proof for the browser. Needs the operation `identify`, and the connection field
   * `identityKey`: a sensitive one with the key, or one that is not sensitive with `false`, which
   * turns the proof off. */
  readonly identity?: true;
  /** The top-level fields of the provider's request that name the receiver or that the adapter
   * sets itself. A notification that writes one in `channels.push.provider` is refused. */
  readonly ownedFields?: readonly string[];
};

/** What a push adapter declares as data: who holds the devices, and what else it can do.
 * `targets: "device"` gets one call per device with an address of a kind it takes;
 * `targets: "user"` gets one call per user, because the provider holds the devices.
 * @example const behavior: PushBehavior = { targets: "device", addresses: ["token"] };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushBehavior =
  | (PushAbilities & {
      readonly targets: "device";
      readonly addresses: readonly DeviceAddress["kind"][];
    })
  | (PushAbilities & { readonly targets: "user"; readonly addresses?: never });
