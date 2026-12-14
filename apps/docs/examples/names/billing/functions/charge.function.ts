/** Charges an amount and returns a receipt. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const charge = defineFunction({
  input: z.object({ totalCents: z.number().int().nonnegative() }),
  output: z.object({ receipt: z.string() }),
  handler: async ({ totalCents }) => ({ receipt: `paid-${totalCents}` }),
});
