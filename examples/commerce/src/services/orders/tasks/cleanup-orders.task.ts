/** Demonstrates retryable cleanup using process-local cancelled orders and key-deduplicated fake mail receipts. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";
import { removeOrdersBefore } from "../helpers/fake-business.js";
import { sendFakeMail } from "../helpers/fake-mail.js";

export const cleanup = defineTask({
  id: "cleanup",
  version: "1",
  execution: "retryable",
  input: z.object({ before: z.string() }),
  output: z.object({ removed: z.number().int().nonnegative() }),
  handler: async ({ before }) => {
    const removed = removeOrdersBefore(before);
    sendFakeMail({
      idempotencyKey: `cleanup:${before}`,
      to: "ops@example.test",
      subject: `Removed ${removed} cancelled orders`,
    });
    return { removed };
  },
});
