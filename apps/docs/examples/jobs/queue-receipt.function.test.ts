/** Tests a job's task identity and a function that triggers the job, with `@relkit/testing`. */
import { expect, test } from "bun:test";
import { invokeFunction } from "@relkit/testing";
import { queueReceipt } from "./queue-receipt.function.js";
import { send, sendReceipt as sendReceiptJob } from "./send-receipt.job.js";

test("keeps the task's identity and version", () => {
  expect(send.ref.id).toBe("send");
  expect(send.version).toBe("1");
  expect(sendReceiptJob.name).toBe("sendReceipt");
});

// #region trigger
test("triggers the job once with the function's input", async () => {
  const triggered: unknown[] = [];
  const sendReceipt = {
    trigger: async (input: unknown) => {
      triggered.push(input);
      return { accepted: true, runId: "run-1" };
    },
  };
  const result = await invokeFunction(
    queueReceipt,
    { orderId: "order-1", receiptKey: "receipt-1" },
    { clients: { jobs: { receipts: { sendReceipt } } } },
  );
  expect(result).toEqual({ accepted: true, runId: "run-1" });
  expect(triggered).toEqual([{ orderId: "order-1", receiptKey: "receipt-1" }]);
});
// #endregion trigger

test("rejects input before it triggers the job", async () => {
  const sendReceipt = {
    trigger: async () => {
      throw new Error("The job must not be triggered");
    },
  };
  await expect(
    invokeFunction(
      queueReceipt,
      { orderId: "", receiptKey: "receipt-1" },
      { clients: { jobs: { receipts: { sendReceipt } } } },
    ),
  ).rejects.toThrow("Input validation failed");
});
