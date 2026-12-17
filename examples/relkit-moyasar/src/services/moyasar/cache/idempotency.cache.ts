/** The Moyasar payment of each order, so a retried charge returns the first payment. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export const idempotency = defineCache({
  key: z.string(),
  value: z.string(),
  defaultTtlMs: 86_400_000,
});
