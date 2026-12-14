/** Validates order input and returns the order priced at 100 cents per item. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const createOrder = defineFunction({
  input: z.object({
    orderId: z.string().min(1),
    sku: z.string().min(1),
    quantity: z.number().int().positive(),
  }),
  output: z.object({ orderId: z.string(), sku: z.string(), totalCents: z.number().int() }),
  handler: ({ orderId, sku, quantity }) => ({ orderId, sku, totalCents: quantity * 100 }),
});
