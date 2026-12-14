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
