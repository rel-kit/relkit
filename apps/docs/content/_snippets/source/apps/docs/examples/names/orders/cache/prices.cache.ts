/** Caches prices by SKU. Without `id`, its stored ID in a name-form service is orders.prices. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export const prices = defineCache({
  key: z.object({ sku: z.string() }),
  value: z.number().int().nonnegative(),
  defaultTtlMs: 60_000,
});
