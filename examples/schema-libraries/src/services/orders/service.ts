/** Exposes the orders functions, event and task, each built with a different schema library. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: [
    "orders.quoteOrder",
    "orders.checkStock",
    "orders.placeOrder",
    "orders.trackShipment",
  ],
  events: ["orders.placed"],
  tasks: ["orders.shipOrder"],
});
