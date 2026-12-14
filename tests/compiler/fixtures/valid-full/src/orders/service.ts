import { defineService } from "relkit";

export const orders = defineService({
  functions: ["orders.authorize", "orders.create", "orders.get"],
});
