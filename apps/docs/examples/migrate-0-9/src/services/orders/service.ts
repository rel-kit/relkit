import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.getOrder", "orders.placeOrder", "orders.priceOrder"],
});
