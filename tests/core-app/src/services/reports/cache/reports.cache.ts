/** Keeps how often a report was attempted and what it counted. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export default defineCache({
  id: "reports.results",
  key: z.string(),
  value: z.object({ attempts: z.number().int(), counted: z.number().int().nullable() }),
  defaultTtlMs: 600_000,
  maxTtlMs: 600_000,
});
