export default defineAgent({
  id: "orders.support",
  runtime: aiSdk(),
  model: "default",
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ answer: z.string() }),
  instructions: "Help with refunds. Refund an order only when the customer asks for it.",
  tools: [refundOrder],

  stateProfile: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop", "approve"],

  limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 30_000 },
});
