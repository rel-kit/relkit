/** An agent that lists its tool by name. */
import { defineAgentRuntime } from "relkit/agent-adapters";
import { defineAgent } from "relkit/agents";
import { s } from "relkit/schema";

export const support = defineAgent({
  runtime: defineAgentRuntime({ adapterId: "echo", integrationId: "echo", options: {} }),
  input: s.object({ message: s.string() }),
  output: s.object({ answer: s.string() }),
  instructions: "Answer.",
  tools: ["orders.lookupOrder"],
  limits: { maxSteps: 2, maxToolCalls: 2, timeoutMs: 1_000 },
});
