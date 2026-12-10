import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const refundOrder = defineFunction({
  id: "orders.refund-order",
  input: z.object({ orderId: z.string() }),
  output: z.object({ refunded: z.boolean() }),
  access: {
    roles: ["admin", "support"],
    permissions: ["orders:refund"],
    allow: ({ session, input }) => session !== null && input.orderId !== "locked",
  },
  handler: async () => ({ refunded: true }),
});
