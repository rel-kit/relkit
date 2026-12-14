/** Reads what the report task recorded. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getReport = defineFunction({
  input: z.object({ name: z.string() }),
  output: z.object({ attempts: z.number().int(), counted: z.number().int().nullable() }),
  dependencies: { cache: ["reports.results"] },
  handler: async ({ name }, context) =>
    (await context.cache.reports.results.get(name)) ?? { attempts: 0, counted: null },
});
