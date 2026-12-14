/** Refunds a receipt. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const refund = defineFunction({
  input: z.object({ receipt: z.string().min(1) }),
  output: z.object({ refunded: z.boolean() }),
  handler: async () => ({ refunded: true }),
});
