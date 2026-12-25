import type { ConnectionName, DescriptorBase, DescriptorMetadata } from "../contracts/index.js";
import type { DurationInput } from "../jobs/duration.types.js";
import type { InferInput, InferOutput, StandardSchemaV1 } from "../schema/index.js";
import type { NotificationProviderFields } from "./push-options.types.js";

export type { NotificationProviderFields } from "./push-options.types.js";

/** A channel a notification reaches a user through.
 * @example const channel: NotificationChannel = "inbox";
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationChannel = "inbox" | "push";

/** What a notification says on one channel, in one language.
 * @example const content: NotificationContent = { title: "Your order is on its way", url: "/orders/ord_1042" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationContent {
  /** The first line. */
  readonly title: string;
  /** The text under the title. */
  readonly body?: string;
  /** Where the notification leads: a path that begins with one `/`, or an `https:` address. */
  readonly url?: string;
  /** The address of a picture. */
  readonly imageUrl?: string;
  /** Values for the client; each one is a string. */
  readonly data?: Readonly<Record<string, string>>;
}

/** What `content` is rendered for, given to it beside the input.
 * @example const context: NotificationContentContext = { locale: "en", channel: "push" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationContentContext {
  /** The language to write in. */
  readonly locale: string;
  /** The channel the text is for. */
  readonly channel: NotificationChannel;
}

/** How soon a notification should be noticed. `"timeSensitive"` may break through a quiet mode.
 * @example const urgency: NotificationUrgency = "passive";
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationUrgency = "passive" | "active" | "timeSensitive";

/** Who decides whether a user gets a notification: `"required"` cannot be turned off, and
 * `"optIn"` keeps push off until the user turns it on. Left out, both channels start on and the
 * user may turn each off.
 * @example const preference: NotificationPreference = "optIn";
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationPreference = "required" | "optIn";

/** How a notification is pushed.
 * @example const push: NotificationPushOptions<{ orderId: string }> = { after: "2 minutes", unless: "seen" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationPushOptions<
  Input,
  Connection extends ConnectionName<"push"> = ConnectionName<"push">,
> {
  /** The `providers.push` entry that sends it. When left out: `default`, else the only entry. */
  readonly connection?: Connection;
  /** How long to wait before the push leaves. Without it, the push leaves at once. */
  readonly after?: DurationInput;
  /** Drops a push that has not left when the user has seen, or read, the inbox entry. */
  readonly unless?: "seen" | "read";
  /** How long the push is worth delivering, `"1 day"` when left out. */
  readonly ttl?: DurationInput;
  /** Gives pushes one key, so that a device shows only the last of them. */
  readonly collapseKey?: (input: Input) => string;
  /** Fields of the provider's own request, laid over the ones RelKit writes: a value, or a
   * function of the input. The entry's adapter types them, and a field RelKit sets is refused. */
  readonly provider?:
    | NotificationProviderFields<Connection>
    | ((input: Input) => NotificationProviderFields<Connection>);
}

/** The channels a notification uses.
 * @example const channels: NotificationChannels<{ orderId: string }> = { inbox: false, push: true };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationChannels<
  Input,
  Connection extends ConnectionName<"push"> = ConnectionName<"push">,
> {
  /** Whether it is kept in the user's inbox. On unless it is `false`; a broadcast has none. */
  readonly inbox?: boolean;
  /** Whether it is pushed to the user's devices, and how. Off unless it is set; a broadcast is
   * always pushed. */
  readonly push?: boolean | NotificationPushOptions<Input, Connection>;
}

/** The provider's fields once defined: the entry typed them where they were written. */
type ProviderRecord = Readonly<Record<string, unknown>>;

/** The push of a defined notification, with its defaults filled in.
 * @example const inspect = (push: NotificationPush<{ orderId: string }>): string => push.ttl;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationPush<Input, Connection extends string = string> extends Omit<
  NotificationPushOptions<Input>,
  "connection" | "ttl" | "provider"
> {
  /** The `providers.push` entry the notification names with `connection`. */
  readonly profile?: Connection;
  /** How long the push is worth delivering. */
  readonly ttl: DurationInput;
  /** Fields of the provider's own request, or a function of the input that gives them. */
  readonly provider?: ProviderRecord | ((input: Input) => ProviderRecord);
}

/** The channels of a defined notification, with their defaults applied.
 * @example const channels: ResolvedNotificationChannels<{ orderId: string }> = { inbox: true };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface ResolvedNotificationChannels<Input, Connection extends string = string> {
  /** Whether it is kept in the user's inbox. */
  readonly inbox: boolean;
  /** How it is pushed; absent when push is off. */
  readonly push?: NotificationPush<Input, Connection>;
}

/** Immutable notification descriptor returned by `defineNotification`.
 * @example const inspect = (notification: NotificationDescriptor): boolean => notification.channels.inbox;
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationDescriptor<
  Id extends string = string,
  Input extends StandardSchemaV1 = StandardSchemaV1,
  Connection extends string = string,
  Broadcast extends boolean = boolean,
> extends DescriptorBase<"notification", Id> {
  /** The input schema. */
  readonly input: Input;
  /** Writes the text from the validated input. */
  readonly content: (
    input: InferOutput<Input>,
    context: NotificationContentContext,
  ) => NotificationContent;
  /** The channels it uses, with their defaults applied. */
  readonly channels: ResolvedNotificationChannels<InferOutput<Input>, Connection>;
  /** Who decides whether a user gets it, when it is not left to the user. */
  readonly preference?: NotificationPreference;
  /** How soon it should be noticed. */
  readonly urgency: NotificationUrgency;
  /** Whether the push provider picks the receivers. */
  readonly broadcast: Broadcast;
  /** Input fields hidden from traces and the Inspector. */
  readonly sensitiveFields?: readonly string[];
  /** Named example inputs, in declared order. */
  readonly examples?: Readonly<Record<string, InferInput<Input>>>;
  /** The example names in declared order, which the graph keeps. */
  readonly exampleOrder?: readonly string[];
}

/** Any notification descriptor when its id and input are not known.
 * @example const notification: NotificationDescriptorAny = orderShipped;
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationDescriptorAny = NotificationDescriptor<string, StandardSchemaV1>;

/** Options of `defineNotification`.
 * @example const options: DefineNotificationOptions<"orderShipped", typeof input> = { input, content: () => ({ title: "Shipped" }) };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface DefineNotificationOptions<
  Id extends string,
  Input extends StandardSchemaV1,
  Connection extends ConnectionName<"push"> = ConnectionName<"push">,
  Broadcast extends boolean = boolean,
> extends DescriptorMetadata {
  /** One word that names it instead of the file name. */
  readonly id?: Id;
  /** A Standard Schema. It types `content`, `send` and the push options that read the input. */
  readonly input: Input;
  /** Writes the text from the validated input, once per channel and language when it is sent. It
   * is synchronous and reads nothing but its arguments. */
  readonly content: (
    input: InferOutput<Input>,
    context: NotificationContentContext,
  ) => NotificationContent;
  /** The channels it uses. When left out: the inbox alone, or push alone for a broadcast. */
  readonly channels?: NotificationChannels<InferOutput<Input>, Connection>;
  /** Who decides whether a user gets it. When left out, the user may turn each channel off. */
  readonly preference?: NotificationPreference;
  /** How soon it should be noticed, `"active"` when left out. */
  readonly urgency?: NotificationUrgency;
  /** Sends one push to an audience the push provider holds, instead of to users. */
  readonly broadcast?: Broadcast;
  /** Input fields to hide from traces and the Inspector. */
  readonly sensitiveFields?: readonly string[];
  /** Named example inputs for the Inspector; the first loads by default. */
  readonly examples?: Readonly<Record<string, InferInput<Input>>>;
}
