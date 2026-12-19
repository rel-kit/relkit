/** Exchange rates, so the export requires a cache. */
import { defineCache } from "relkit/cache";
import { s } from "relkit/schema";

export const rates = defineCache({
  key: s.object({ currency: s.string() }),
  value: s.object({ rate: s.number() }),
  defaultTtlMs: 60_000,
});
