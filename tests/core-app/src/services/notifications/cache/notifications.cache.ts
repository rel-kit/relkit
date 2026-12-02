/** Remembers which orders the event consumer has seen, so a later request can read it. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export default defineCache({
  id: "notifications.seen",
  key: z.object({ orderId: z.string() }),
  value: z.object({ orderId: z.string() }),
  defaultTtlMs: 600_000,
  maxTtlMs: 600_000,
});
