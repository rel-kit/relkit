/** Counts the runs the schedule started. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export default defineCache({
  id: "reports.ticks",
  key: z.string(),
  value: z.number().int().nonnegative(),
  defaultTtlMs: 600_000,
  maxTtlMs: 600_000,
});
