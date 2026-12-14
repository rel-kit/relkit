import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { s } from "relkit/schema";

export const assistant = defineAgent({
  runtime: langchain(),
  // The earlier form: the entry named by model, where connection names it now.
  model: "smart",
  input: s.object({ message: s.string() }),
  output: s.object({ answer: s.string() }),
  instructions: "Answer.",
  tools: [],
  limits: { maxSteps: 2, maxToolCalls: 2, timeoutMs: 1_000 },
});
