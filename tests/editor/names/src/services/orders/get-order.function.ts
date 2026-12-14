/** Reads an order. Its word comes from its file name, and it fails with a listed error by name. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const getOrder = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ total: s.number() }),
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "") return context.fail("orders.notFound", { orderId });
    return { total: 1 };
  },
});
