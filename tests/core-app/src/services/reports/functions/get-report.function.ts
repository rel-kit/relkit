/** Reads what the report task recorded. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import reports from "../cache/reports.cache.js";

export default defineFunction({
  id: "reports.get-report",
  input: z.object({ name: z.string() }),
  output: z.object({ attempts: z.number().int(), counted: z.number().int().nullable() }),
  dependencies: { cache: { reports } },
  handler: async ({ name }, context) =>
    (await context.cache.reports.get(name)) ?? { attempts: 0, counted: null },
});
