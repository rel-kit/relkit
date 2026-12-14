import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const queueReceipt = defineFunction({
  input: z.object({ orderId: z.string().min(1), receiptKey: z.string().min(1) }),
  output: z.object({ accepted: z.boolean(), runId: z.string() }),
  dependencies: { jobs: ["receipts.sendReceipt"] },
  handler: async (input, context) => {
    const run = await context.jobs.receipts.sendReceipt.trigger(input);
    return { accepted: run.accepted, runId: run.runId };
  },
});
