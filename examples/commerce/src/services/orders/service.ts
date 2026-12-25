/** Declares the orders service boundary without acquiring native clients. */
// #region members
import { defineService } from "relkit/services";
// #endregion members

// #region members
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
// #endregion members
