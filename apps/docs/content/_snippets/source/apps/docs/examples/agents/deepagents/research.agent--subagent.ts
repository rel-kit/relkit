export const inventory = defineAgent({
  id: "inventory",
  runtime: langchain(),
  description: "Checks whether an order's items are in stock.",
  input: question,
  output: answer,
  instructions: "Answer the delegated stock question in one sentence.",
  tools: [],
  limits: { maxSteps: 3, maxToolCalls: 2, timeoutMs: 30_000 },
});
