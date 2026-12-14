import { defineJob, defineTask } from "relkit/jobs";
import { z } from "zod";
import { receiptInput } from "./send-receipt.function.js";

export const send = defineTask({
  id: "send",
  version: "1",
  input: receiptInput,
  output: z.object({ receiptId: z.string() }),
  handler: async ({ orderId, receiptKey }) => ({ receiptId: `${orderId}:${receiptKey}` }),
});

// The job `receipts.sendReceipt`, which runs the task `receipts.send`.
export const sendReceipt = defineJob({
  name: "sendReceipt",
  task: "receipts.send",
  connection: "queue",
});
