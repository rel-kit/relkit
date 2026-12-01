/** Delegates offline inventory checks to an inherited-model specialist using shared persistence and a private bucket workspace. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { supportInput, supportOutput } from "../../../platform/schemas.js";
import agentWorkspace from "../buckets/agent-workspace.bucket.js";
import lookupOrder from "../tools/lookup-order.tool.js";
import { createCommerceModel } from "./commerce-model.js";
import { orderCheckpoints, orderMemory } from "./order-agent-persistence.js";

const inventorySpecialist = defineAgent({
  id: "inventory-specialist",
  runtime: langchain(),
  description: "Checks inventory delegated by the commerce assistant.",
  input: supportInput,
  output: supportOutput,
  instructions: "COMMERCE_INVENTORY_SPECIALIST: answer the delegated inventory question.",
  tools: [lookupOrder],
  limits: { maxSteps: 3, maxToolCalls: 2, timeoutMs: 10_000 },
});

const orderDeep = defineAgent({
  runtime: langchain({
    model: createCommerceModel("deep"),
    subagents: [inventorySpecialist],
    // A bucket backend gives each agent and thread a private prefix that nothing outside the
    // thread writes, so these paths hold only the skills and memory files this thread wrote.
    // Guidance every thread shares belongs on a native backend such as FilesystemBackend.
    skills: ["/skills/commerce/"],
    memory: ["/AGENTS.md"],
    backend: agentWorkspace,
    checkpointer: orderCheckpoints,
    store: orderMemory,
  }),
  input: supportInput,
  output: supportOutput,
  instructions: "Delegate inventory checks to the specialist and return its conclusion.",
  tools: [],
  limits: { maxSteps: 6, maxToolCalls: 4, timeoutMs: 60_000 },
  stateProfile: "agents",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop"],
});

export default orderDeep;
