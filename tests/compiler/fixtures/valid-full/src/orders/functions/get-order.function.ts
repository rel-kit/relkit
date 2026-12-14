import { defineFunction } from "relkit";
import { lookupInput, orderOutput } from "../../platform/schemas.js";

export const get = defineFunction({
  id: "get",
  input: lookupInput,
  output: orderOutput,
  handler: async (input) => ({ orderId: input.orderId, totalCents: 100 }),
});
