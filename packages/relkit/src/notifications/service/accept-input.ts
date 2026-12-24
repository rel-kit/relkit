/**
 * What the client of a handler passes to `accept`. It has its own file because the client names its
 * type, and whatever imports the engine would otherwise compile the service's database as well.
 */
import { s, type InferInput } from "../../schema/index.js";
import { notificationContent } from "../client-content.js";
import { MAX_RECIPIENTS } from "../runtime-errors.js";

/** The users a send names, each once, and the text the client wrote. */
export const acceptInput = s.object({
  notification: s.string(),
  users: s
    .array(s.string().min(1))
    .refine(
      (users) => users.length > 0 && users.length <= MAX_RECIPIENTS,
      "Expected 1 to 500 users",
    ),
  content: notificationContent,
  idempotencyKey: s.string().optional(),
});

/** The type of {@link acceptInput}. */
export type AcceptInput = InferInput<typeof acceptInput>;
