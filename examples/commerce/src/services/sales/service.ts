/** Declares the sales service: orders placed per store, and the store's sales reports. */
import { defineService } from "relkit/services";

export const sales = defineService({
  functions: ["sales.placeOrder", "sales.storeSales", "sales.customerRevenue"],
});
