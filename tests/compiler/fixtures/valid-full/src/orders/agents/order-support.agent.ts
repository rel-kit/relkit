/** Declares the full compiler fixture support agent using the explicit native integration owner. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { agentInput, agentOutput } from "../../platform/schemas.js";

const fixtureModel = {
  invoke: async () => {
    throw new Error("Compiler fixtures do not execute models");
  },
} as never;

export const orderSupport = defineAgent({
  runtime: langchain({ model: fixtureModel }),
  input: agentInput,
  output: agentOutput,
  instructions: "Answer order questions.",
  tools: ["orders.lookupOrder"],
  limits: { maxSteps: 2, maxToolCalls: 2, timeoutMs: 1_000 },
});
