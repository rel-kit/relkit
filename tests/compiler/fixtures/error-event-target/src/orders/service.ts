import { defineService } from "relkit";

export const orders = defineService({
  functions: ["orders.handle"],
  events: ["orders.created"],
});
