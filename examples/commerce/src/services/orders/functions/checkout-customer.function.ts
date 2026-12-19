/** Returns the customer an order's checkout recorded, for the payments service's getCustomer hook. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { orderLookupInput } from "../../../platform/schemas.js";

export const checkoutCustomer = defineFunction({
  input: orderLookupInput,
  output: z.object({ name: z.string(), email: z.string() }),
  dependencies: { cache: ["orders.checkouts"] },
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    const checkout = await context.cache.orders.checkouts.get(orderId);
    if (checkout === undefined) return context.fail("orders.notFound", { orderId });
    // A checkout records only the customer's email, so it stands in for the name too.
    return { name: checkout.email, email: checkout.email };
  },
});
