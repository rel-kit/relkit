/** Declares the orders service with the status function its route calls. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.createOrder", "orders.priceOrder", "orders.updateStatus"],
});
