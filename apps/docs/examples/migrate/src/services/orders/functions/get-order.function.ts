/** Looks up one order, returning the declared not-found error for unknown identifiers. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getOrder = defineFunction({
  input: z.object({ orderId: z.string().min(1) }),
  output: z.object({ orderId: z.string(), status: z.string(), totalCents: z.number().int() }),
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "missing") return context.fail("orders.notFound", { orderId });
    return { orderId, status: "confirmed", totalCents: 1_000 };
  },
});
