import { defineEventFunction } from "relkit";

export const orderCreatedTrigger = defineEventFunction({
  event: "orders.missing",
  handler: async () => {},
});
