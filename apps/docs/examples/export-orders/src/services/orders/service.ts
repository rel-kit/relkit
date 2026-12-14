/** Declares the orders service boundary and its public members. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.health", "orders.startExport"],
  tasks: ["orders.exportOrders"],
});
