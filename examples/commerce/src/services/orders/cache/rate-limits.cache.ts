/** Declares nonnegative counters keyed by strings in the timeline cache profile for order rate-limit examples. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

// #region counters
const rateLimits = defineCache({
  id: "orders.rate-limits",
  connection: "timeline",
  key: z.string(),
  value: z.number().int().nonnegative(),
});
// #endregion counters

export default rateLimits;
