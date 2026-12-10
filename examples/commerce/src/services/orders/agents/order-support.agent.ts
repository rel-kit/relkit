/** Composes the offline support model, explicit order/native tools, todo middleware and shared checkpoint/memory drivers. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { todoListMiddleware } from "langchain";
import { supportInput, supportOutput } from "../../../platform/schemas.js";
import lookupOrder from "../tools/lookup-order.tool.js";
import cancelOrder from "../tools/cancel-order.tool.js";
import { createCommerceModel } from "./commerce-model.js";
import { orderCheckpoints, orderMemory } from "./order-agent-persistence.js";
import { orderStatus } from "./order-native-tool.js";

// #region client
const orderSupport = defineAgent({
  // #endregion client
  // LangChain runs the agent; its native model, tool, middleware and persistence stay in its options.
  runtime: langchain({
    model: createCommerceModel("support"),
    tools: [orderStatus],
    middleware: [todoListMiddleware()],
    checkpointer: orderCheckpoints,
    store: orderMemory,
  }),
  // Inputs and final answers remain schema checked around the model call.
  input: supportInput,
  output: supportOutput,
  instructions: "Answer order questions using the read-only order lookup tool.",
  // Only explicitly listed application tools are available to the agent.
  tools: [lookupOrder, cancelOrder],
  // Bound both tool use and total execution time.
  limits: { maxSteps: 4, maxToolCalls: 4, timeoutMs: 60_000 },
  // #region client
  state: "agents",
  client: { public: true, state: ["todos"] },
  chat: { input: "message", output: "answer" },
  controls: ["steer", "follow-up", "stop", "approve"],
});
// #endregion client

export default orderSupport;
