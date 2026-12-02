/** Counts one scheduled run. */
import { defineTask } from "relkit/tasks";
import { z } from "zod";
import ticks from "../cache/ticks.cache.js";

export default defineTask({
  id: "reports.tick",
  version: "1",
  execution: "durable",
  input: z.object({}),
  output: z.object({}),
  dependencies: { cache: { ticks } },
  handler: async (_input, context) => {
    await context.cache.ticks.increment("all");
    return {};
  },
});
