/** Reads one order. The orders service lists it, so other services may call it. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region context-fail
export const getOrder = defineFunction({
  input: z.object({ orderId: z.string().min(1) }),
  output: z.object({ orderId: z.string(), status: z.string() }),
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "missing") return context.fail("orders.notFound", { orderId });
    return { orderId, status: "placed" };
  },
});
// #endregion context-fail
