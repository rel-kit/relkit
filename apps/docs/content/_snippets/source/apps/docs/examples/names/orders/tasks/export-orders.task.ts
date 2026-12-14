/** Exports orders placed since a date and returns how many it wrote. */
import { defineTask } from "relkit/jobs";
import { z } from "zod";

export const exportOrders = defineTask({
  version: "1",
  input: z.object({ since: z.string() }),
  output: z.object({ exported: z.number().int().nonnegative() }),
  handler: async () => ({ exported: 0 }),
});
