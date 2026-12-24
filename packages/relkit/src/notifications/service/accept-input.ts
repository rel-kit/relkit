/**
 * What the client of a handler passes to `accept`. It has its own file because the client names its
 * type, and whatever imports the engine would otherwise compile the service's database as well.
 */
import type { JsonValue } from "../../contracts/index.js";
import { s, type InferInput } from "../../schema/index.js";
import { notificationContent } from "../client-content.js";
import { MAX_RECIPIENTS } from "../runtime-errors.js";

/** The audience a broadcast is sent to, as the delivery keeps it. */
export type SentAudience = { readonly group: string } | { readonly provider: JsonValue };

const audience = s.union([s.object({ group: s.string() }), s.object({ provider: s.unknown() })]);

/** Who a send names, the users each once, and the texts the client wrote. */
export const acceptInput = s.object({
  notification: s.string(),
  /** None for a broadcast. */
  users: s
    .array(s.string().min(1))
    .refine((users) => users.length <= MAX_RECIPIENTS, "Expected at most 500 users"),
  audience: audience.optional(),
  /** The language the send names. */
  locale: s.string().optional(),
  /** The validated input, for the texts of devices in other languages. */
  input: s.unknown(),
  /** The text of each channel the notification uses, in `locale` or else the default language. */
  texts: s.object({
    inbox: notificationContent.optional(),
    push: notificationContent.optional(),
  }),
  idempotencyKey: s.string().optional(),
});

/** The type of {@link acceptInput}. */
export type AcceptInput = InferInput<typeof acceptInput>;
