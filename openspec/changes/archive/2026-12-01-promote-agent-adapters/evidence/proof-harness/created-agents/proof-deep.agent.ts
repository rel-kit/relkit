/** A DeepAgents agent that interrupts before its native tool runs. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { z } from "zod";
import { createProofModel, danger } from "./proof-model.js";
import { proofCheckpoints } from "./proof-checkpoints.js";

export default defineAgent({
  id: "hello.proof-deep",
  runtime: langchain({
    model: createProofModel(),
    tools: [danger],
    interruptOn: { danger: { allowedDecisions: ["approve", "reject"] } },
    checkpointer: proofCheckpoints,
  }),
  input: z.object({ message: z.string() }),
  output: z.object({ answer: z.string() }),
  instructions: "Call danger once, then finish.",
  tools: [],
  limits: { maxSteps: 6, maxToolCalls: 3, timeoutMs: 30_000 },
  stateProfile: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop"],
});
