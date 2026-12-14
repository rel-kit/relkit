/** Stores a receipt through its declared bucket; storage failures become a declared error while cancellation propagates. */
import { defineFunction } from "relkit/functions";
import { receiptInput, receiptOutput } from "../../../platform/schemas.js";

export const sendReceipt = defineFunction({
  input: receiptInput,
  output: receiptOutput,
  errors: ["receipts.storageUnavailable"],
  dependencies: { buckets: ["receipts.objects"] },
  handler: async (input, context) => {
    context.log.info("receipt.sent", {
      orderId: input.orderId,
      receiptKey: input.receiptKey,
    });
    try {
      await context.buckets.receipts.objects.put(
        input.receiptKey,
        new TextEncoder().encode(JSON.stringify({ orderId: input.orderId })),
        { contentType: "application/json" },
      );
    } catch (cause) {
      if (context.signal.aborted) throw cause;
      return context.fail("receipts.storageUnavailable", { receiptKey: input.receiptKey });
    }
    return { receiptId: `${input.orderId}:${input.receiptKey}` };
  },
});
