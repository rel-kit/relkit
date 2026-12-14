/** Answers refund requests with the Vercel AI SDK, on the `providers.ai` entry `default`. */
import { aiSdk } from "@relkit/ai-sdk";
import { defineAgent } from "relkit/agents";
import { z } from "zod";

// #region agent
export const support = defineAgent({
  id: "support",
  runtime: aiSdk(),
  connection: "default",
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ answer: z.string() }),
  instructions: "Help with refunds. Refund an order only when the customer asks for it.",
  tools: ["orders.refund"],

  state: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop", "approve"],

  limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 30_000 },
});
// #endregion agent
