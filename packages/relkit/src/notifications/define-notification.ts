/**
 * Defines a notification: data that names its input, its text and its channels. Defining one sends
 * nothing and loads no push adapter. Rules that join two options, such as `unless` without an
 * inbox, are left to `relkit check`, which can name the descriptor's file.
 */
import { createDescriptorBase, deepFreeze, type ConnectionName } from "../contracts/index.js";
import { assertExamples, assertTemplateOptions } from "../contracts/template-descriptor.js";
import { createUnboundIdentity } from "../invocation/index.js";
import { keepDefinition } from "../invocation/kept-definition.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import type {
  DefineNotificationOptions,
  NotificationDescriptor,
  NotificationPreference,
  NotificationUrgency,
} from "./define-notification.types.js";
import type { BroadcastCheck } from "./push-options.types.js";
import { resolveChannels } from "./notification-channels.js";
import { assertBoolean, assertChoice, copySensitiveFields } from "./notification-options.js";

const OPTIONS: ReadonlySet<string> = new Set([
  "id",
  "input",
  "content",
  "channels",
  "preference",
  "urgency",
  "broadcast",
  "sensitiveFields",
  "examples",
  "title",
  "description",
  "tags",
]);

const PREFERENCES: readonly NotificationPreference[] = ["required", "optIn"];
const URGENCIES: readonly NotificationUrgency[] = ["passive", "active", "timeSensitive"];

/** Defines a notification. Put it in `notifications/<name>.notification.ts` of the service that
 * owns it. With `input` and `content` alone it reaches the user's inbox.
 * @param options - The input schema, the text and the optional channels, preference, urgency and
 * examples.
 * @returns An immutable descriptor that handlers declare under `dependencies.notifications`.
 * @throws TypeError for an unknown option, an input that is not a Standard Schema, or a malformed
 * field.
 * @example
 * export const orderShipped = defineNotification({
 *   input: z.object({ orderId: z.string(), carrier: z.string() }),
 *   content: ({ orderId, carrier }) => ({
 *     title: "Your order is on its way",
 *     body: `Order ${orderId} left with ${carrier}.`,
 *     url: `/orders/${orderId}`,
 *   }),
 *   channels: { push: { after: "2 minutes", unless: "seen" } },
 * });
 * @experimental Notifications are Labs and can change in any release.
 */
export function defineNotification<
  const Id extends string,
  const Input extends StandardSchemaV1,
  const Connection extends ConnectionName<"push"> = never,
  const Broadcast extends boolean = false,
>(
  options: DefineNotificationOptions<Id, Input, Connection, Broadcast> &
    BroadcastCheck<Broadcast, Connection>,
): NotificationDescriptor<Id, Input, Connection, Broadcast> {
  assertTemplateOptions("defineNotification", options, OPTIONS);
  if (typeof options.content !== "function")
    throw new TypeError("defineNotification content must be a function of the input.");
  assertBoolean("broadcast", options.broadcast);
  assertChoice("preference", options.preference, PREFERENCES);
  assertChoice("urgency", options.urgency, URGENCIES);
  assertExamples("defineNotification", options.examples);

  const broadcast = options.broadcast ?? false;
  const channels = resolveChannels(options.channels, broadcast);
  const sensitiveFields = copySensitiveFields(options.sensitiveFields);
  const base = createDescriptorBase(
    "notification",
    (options.id ?? createUnboundIdentity()) as Id,
    options,
  );

  return keepDefinition(
    deepFreeze({
      ...base,
      input: options.input,
      content: options.content,
      channels,
      urgency: options.urgency ?? "active",
      broadcast,
      ...(options.preference === undefined ? {} : { preference: options.preference }),
      ...(sensitiveFields === undefined ? {} : { sensitiveFields }),
      ...(options.examples === undefined
        ? {}
        : { examples: { ...options.examples }, exampleOrder: Object.keys(options.examples) }),
    }),
    defineNotification,
    options,
  ) as unknown as NotificationDescriptor<Id, Input, Connection, Broadcast>;
}
