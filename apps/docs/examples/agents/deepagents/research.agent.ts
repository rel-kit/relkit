/** A DeepAgents support agent: it delegates stock checks, keeps files in a bucket and asks before delegating. */
import { langchain } from "@relkit/langchain";
import { defineAgent } from "relkit/agents";
import { z } from "zod";
import { checkpoints, memory } from "./support-checkpoints.js";
import workspace from "./workspace.bucket.js";

const question = z.object({ message: z.string().min(1) });
const answer = z.object({ answer: z.string() });

// #region subagent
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
// #endregion subagent

// #region agent
export default defineAgent({
  id: "support.research",
  runtime: langchain({
    subagents: [inventory],
    skills: ["/skills/"],
    memory: ["/AGENTS.md"],
    backend: workspace,
    checkpointer: checkpoints,
    store: memory,
    interruptOn: { task: { allowedDecisions: ["approve", "reject"] } },
  }),
  model: "default",
  input: question,
  output: answer,
  instructions: "Delegate stock checks to the inventory agent. Keep what you learn in /AGENTS.md.",
  tools: [],

  stateProfile: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop"],

  limits: { maxSteps: 10, maxToolCalls: 6, timeoutMs: 60_000 },
});
// #endregion agent
