const scripted = new MockLanguageModelV4({
  doStream: [
    {
      stream: convertArrayToReadableStream([
        toolCall("call-1", "orders_refund", { orderId: "o1" }),
        finish,
      ]),
    },
    {
      stream: convertArrayToReadableStream([
        { type: "text-start", id: "t" },
        { type: "text-delta", id: "t", delta: "Order o1 " },
        { type: "text-delta", id: "t", delta: "is refunded." },
        { type: "text-end", id: "t" },
        toolCall("call-2", "relkit_output", { value: { answer: "Order o1 is refunded." } }),
        finish,
      ]),
    },
  ],
});
// Every model ID the app's profiles bind resolves to the scripted model; nothing leaves the process.
globalThis.AI_SDK_DEFAULT_PROVIDER = customProvider({
  languageModels: { "openai/gpt-5": scripted },
});
