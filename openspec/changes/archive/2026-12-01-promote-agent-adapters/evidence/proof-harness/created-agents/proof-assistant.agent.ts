/** A LangChain agent whose native tool waits for a human decision through LangChain's middleware. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { humanInTheLoopMiddleware } from "langchain";
import { z } from "zod";
import { createProofModel, danger } from "./proof-model.js";
import { proofCheckpoints } from "./proof-checkpoints.js";

export default defineAgent({
  id: "hello.proof-assistant",
  runtime: langchain({
    model: createProofModel(),
    tools: [danger],
    // LangChain types this option as never with zod 4; the value is its documented config.
    middleware: [humanInTheLoopMiddleware({ interruptOn: { danger: true } } as never)],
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
