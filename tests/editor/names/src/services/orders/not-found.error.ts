/** The error `orders.notFound`; its stored ID keeps the kebab-case word. */
import { defineError } from "relkit/functions";
import { s } from "relkit/schema";

export const notFound = defineError({
  id: "orders.not-found",
  data: s.object({ orderId: s.string() }),
  message: "Order not found",
});
