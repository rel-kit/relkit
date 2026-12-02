/** Reads how often the schedule has run. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import ticks from "../cache/ticks.cache.js";

export default defineFunction({
  id: "reports.get-ticks",
  input: z.object({}),
  output: z.object({ count: z.number().int() }),
  dependencies: { cache: { ticks } },
  handler: async (_input, context) => ({ count: (await context.cache.ticks.get("all")) ?? 0 }),
});
