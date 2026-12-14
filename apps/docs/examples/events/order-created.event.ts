import { defineEvent } from "relkit/events";
import { z } from "zod";

export const created = defineEvent({
  id: "created",
  version: 1,
  input: z.object({
    orderId: z.string().min(1),
    sku: z.string().min(1),
    totalCents: z.number().int().nonnegative(),
  }),
});
