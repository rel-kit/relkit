/** Refunds one order; the guide's tool exposes it to the agent behind an approval. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const refunded: string[] = [];

export default defineFunction({
  id: "orders.refund",
  input: z.object({ orderId: z.string() }),
  output: z.object({ refunded: z.boolean() }),
  handler: async ({ orderId }) => {
    refunded.push(orderId);
    return { refunded: true };
  },
});
