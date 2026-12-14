import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const receiptInput = z.object({
  orderId: z.string().min(1),
  receiptKey: z.string().min(1),
});

export const sendReceipt = defineFunction({
  input: receiptInput,
  output: z.object({ receiptId: z.string() }),
  handler: async ({ orderId, receiptKey }) => ({ receiptId: `${orderId}:${receiptKey}` }),
});
