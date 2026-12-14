/** Answers order questions with one tool, listed by name. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { z } from "zod";

// #region tools
// #region connection
export const assistant = defineAgent({
  // #endregion tools
  runtime: langchain(),
  connection: "smart",
  model: "gpt-5-mini",
  // #endregion connection
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ answer: z.string() }),
  instructions: "Answer order questions. Use lookupOrder to read an order.",
  // #region tools
  tools: ["orders.lookupOrder"],
  // #endregion tools
  limits: { maxSteps: 4, maxToolCalls: 4, timeoutMs: 10_000 },
  // #region tools
  // #region connection
});
// #endregion connection
// #endregion tools
