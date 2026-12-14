/** Counts requests per customer for the orders routes' rate limit. Its values are numbers. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export const rateLimits = defineCache({
  key: z.string(),
  value: z.number().int().nonnegative(),
});
