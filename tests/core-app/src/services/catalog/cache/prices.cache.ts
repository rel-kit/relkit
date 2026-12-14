/** Caches product prices; the default lifetime is short enough for a test to see one expire. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export const prices = defineCache({
  key: z.object({ sku: z.string() }),
  value: z.number().int().nonnegative(),
  defaultTtlMs: 500,
  maxTtlMs: 60_000,
});
