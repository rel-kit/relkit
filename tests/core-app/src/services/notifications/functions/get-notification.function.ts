/** Reads whether the event consumer has recorded an order. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import seen from "../cache/notifications.cache.js";

export default defineFunction({
  id: "notifications.get",
  input: z.object({ orderId: z.string() }),
  output: z.object({ seen: z.boolean() }),
  dependencies: { cache: { seen } },
  handler: async ({ orderId }, context) => ({
    seen: (await context.cache.seen.get({ orderId })) !== undefined,
  }),
});
