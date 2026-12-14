/** Counts a report's lines; a flaky report fails its first attempt, so the run has to be retried. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";

export const build = defineTask({
  id: "build",
  version: "1",
  execution: "durable",
  input: z.object({ name: z.string(), lines: z.array(z.string()), flaky: z.boolean() }),
  output: z.object({ counted: z.number().int().nonnegative() }),
  dependencies: { cache: ["reports.results"] },
  retry: { maxAttempts: 3 },
  handler: async ({ name, lines, flaky }, context) => {
    const attempts = ((await context.cache.reports.results.get(name))?.attempts ?? 0) + 1;
    await context.cache.reports.results.set(name, { attempts, counted: null });
    if (flaky && attempts === 1) throw new Error("The first attempt fails.");
    await context.cache.reports.results.set(name, { attempts, counted: lines.length });
    return { counted: lines.length };
  },
});
