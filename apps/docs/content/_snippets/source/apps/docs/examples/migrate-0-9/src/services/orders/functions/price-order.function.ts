import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const priceOrder = defineFunction({
  input: s.object({ quantity: s.number().int().positive() }),
  output: s.object({ totalCents: s.number() }),
  handler: async ({ quantity }) => ({ totalCents: quantity * 1_000 }),
});
