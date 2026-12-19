/** Holds each checkout's customer and payment status, keyed by order, for a day. */
import { defineCache } from "relkit/cache";
import { z } from "zod";

export const checkouts = defineCache({
  connection: "requests",
  key: z.string(),
  value: z.object({
    email: z.string(),
    totalCents: z.number().int().nonnegative(),
    status: z.enum(["pending", "paid"]),
  }),
  defaultTtlMs: 86_400_000,
  maxTtlMs: 86_400_000,
});
