import type { JsonValue } from "../contracts/index.js";
import type { GraphNodeBase } from "./model.js";
import type { TemplateExample } from "./template-nodes.types.js";

/**
 * A notification the application declares with `defineNotification`: its input schema, examples, the
 * channels it uses and who decides whether a user gets it. Its text is a function, so the graph has
 * none of it.
 * @experimental Notifications are Labs and can change in any release.
 * @example const inspect = (value: NotificationNode): void => { console.log(value.channels); };
 */
export interface NotificationNode extends GraphNodeBase<"notification"> {
  readonly input: JsonValue;
  /** Named example inputs, in declared order. */
  readonly examples?: readonly TemplateExample[];
  /** The channels it uses, the inbox first. */
  readonly channels: readonly ("inbox" | "push")[];
  /** `"required"` or `"optIn"`; absent when the user may turn each channel off. */
  readonly preference?: "required" | "optIn";
  /** How soon it should be noticed. */
  readonly urgency: "passive" | "active" | "timeSensitive";
  /** Whether the push provider picks the receivers. */
  readonly broadcast: boolean;
  /** Input fields hidden from traces and the Inspector. */
  readonly sensitiveFields?: readonly string[];
  /** The entry of `providers.push` it names with `connection`, if any. */
  readonly profile?: string;
}
