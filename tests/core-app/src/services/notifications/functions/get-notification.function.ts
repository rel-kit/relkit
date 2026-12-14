/** Reads whether the event consumer has recorded an order. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { seen } from "../cache/notifications.cache.js";

export const get = defineFunction({
  id: "get",
  input: z.object({ orderId: z.string() }),
  output: z.object({ seen: z.boolean() }),
  dependencies: { cache: ["notifications.seen"] },
  handler: async ({ orderId }, context) => ({
    seen: (await context.cache.notifications.seen.get({ orderId })) !== undefined,
  }),
});
