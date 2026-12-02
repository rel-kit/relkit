/** Offline agent that calls the greeting tool once and then answers. */
import { defineAgent } from "relkit/agents";
import { langchain } from "@relkit/langchain";
import { FakeToolCallingModel } from "langchain";
import { z } from "zod";
import greet from "../tools/greet.tool.js";

export default defineAgent({
  id: "assistant.main",
  runtime: langchain({
    model: new FakeToolCallingModel({
      toolCalls: [
        [{ name: "assistant_greet", args: { name: "Ada" }, id: "greet-1" }],
        [{ name: "relkit_output", args: { value: { answer: "Greeted Ada." } }, id: "output-1" }],
      ],
    }),
  }),
  input: z.object({ message: z.string().min(1) }),
  output: z.object({ answer: z.string() }),
  instructions: "Greet the person the message names.",
  tools: [greet],
  stateProfile: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop"],
  limits: { maxSteps: 4, maxToolCalls: 2, timeoutMs: 10_000 },
});
