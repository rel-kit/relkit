/** Lists the orders service's public functions and events by name, without importing them. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.createOrder", "orders.getOrder", "orders.authorizeOrder"],
  events: ["orders.orderCreated"],
});
