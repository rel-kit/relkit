/** Answers refund requests with the Vercel AI SDK, on the model profile bound in relkit.config.ts. */
import { aiSdk } from "@relkit/ai-sdk";
import { defineAgent } from "relkit/agents";
import { z } from "zod";
import refundOrder from "./refund-order.tool.js";

// #region agent
export default defineAgent({
  id: "orders.support",
  runtime: aiSdk(),
  model: "default",
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ answer: z.string() }),
  instructions: "Help with refunds. Refund an order only when the customer asks for it.",
  tools: [refundOrder],

  stateProfile: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop", "approve"],

  limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 30_000 },
});
// #endregion agent
