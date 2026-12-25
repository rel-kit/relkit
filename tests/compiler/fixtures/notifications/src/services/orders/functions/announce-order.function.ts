import { defineEventFunction } from "relkit/events";

export const announceOrder = defineEventFunction({
  event: "orders.parcelLeft",
  delivery: "ephemeral",
  dependencies: { notifications: ["orders"] },
  handler: async () => {},
});
