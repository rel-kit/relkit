/** Answers greeting questions with one RelKit tool, on the `providers.ai` entry `default`. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { z } from "zod";

export const assistant = defineAgent({
  runtime: langchain(),
  connection: "default",

  input: z.object({ message: z.string().min(1) }),
  output: z.object({ answer: z.string() }),
  instructions: "Answer greeting questions. Use the lookup tool to read the greeting for a name.",
  tools: ["hello.lookup"],

  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop"],

  limits: { maxSteps: 4, maxToolCalls: 4, timeoutMs: 10_000 },
});
