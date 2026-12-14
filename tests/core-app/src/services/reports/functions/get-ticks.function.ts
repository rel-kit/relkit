/** Reads how often the schedule has run. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getTicks = defineFunction({
  input: z.object({}),
  output: z.object({ count: z.number().int() }),
  dependencies: { cache: ["reports.ticks"] },
  handler: async (_input, context) => ({
    count: (await context.cache.reports.ticks.get("all")) ?? 0,
  }),
});
