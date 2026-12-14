/** Counts one scheduled run. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export const tick = defineTask({
  version: "1",
  execution: "durable",
  input: z.object({}),
  output: z.object({}),
  dependencies: { cache: ["reports.ticks"] },
  handler: async (_input, context) => {
    await context.cache.reports.ticks.increment("all");
    return {};
  },
});
