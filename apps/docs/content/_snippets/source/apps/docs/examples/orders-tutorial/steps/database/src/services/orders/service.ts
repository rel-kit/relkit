/** Exposes tutorial creation, lookup and pricing functions through the immediate orders service boundary. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.createOrder", "orders.getOrder", "orders.priceOrder"],
});
