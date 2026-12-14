/** The orders service of the editor's names fixture, listing its members by name. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.getOrder", "orders.createOrder", "orders.reorder"],
  tasks: ["orders.exportOrders"],
  jobs: ["orders.exportOrders"],
});
