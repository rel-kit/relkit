/** Published when an order leaves the warehouse. */
import { defineEvent } from "relkit/events";
import { z } from "zod";

export const orderLeft = defineEvent({
  input: z.object({
    orderId: z.string(),
    buyerId: z.string(),
    sellerId: z.string(),
    carrier: z.string(),
  }),
});
