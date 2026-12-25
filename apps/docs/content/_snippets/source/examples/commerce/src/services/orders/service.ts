/** Declares the orders service boundary without acquiring native clients. */
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: [
    "orders.createOrder",
    "orders.deleteOrder",
    "orders.getOrder",
    "orders.searchOrders",
    "orders.updateOrder",
    "orders.authorizeOrder",
    "orders.streamOrderReport",
    "orders.sendReceipt",
    "orders.checkout",
    "orders.checkoutCustomer",
    "orders.shipOrder",
  ],
  tasks: ["orders.cleanup", "orders.exportOrders"],
  jobs: ["orders.cleanup", "orders.exportOrders"],
});
