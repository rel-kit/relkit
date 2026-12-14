/** Checks assistant.agent through the supported public RelKit APIs. */
import { afterAll, expect, test } from "bun:test";
import { invokeAgent } from "@relkit/langchain";
import { createTestApplication } from "@relkit/testing";
import config from "../../relkit.config.js";
import { assistant, uppercase } from "@app/services/hello/agents/assistant.agent.js";
import { lookup } from "@app/services/hello/tools/lookup.tool.js";

// The assistant names its tool and the tool its function: the names resolve once the app starts.
const testApp = await createTestApplication(config, { fakes: "all" });
afterAll(() => testApp.close());

test("assistant runs native tools and todo middleware without a paid provider", async () => {
  expect(assistant.tools).toEqual([expect.objectContaining({ name: "hello.lookup" }), uppercase]);
  expect(assistant.middleware.map((middleware) => middleware.name)).toEqual(["todoListMiddleware"]);
  expect(assistant.client?.state).toEqual(["todos"]);
  expect(assistant.limits).toEqual({ maxSteps: 4, maxToolCalls: 4, timeoutMs: 10_000 });

  await expect(
    invokeAgent({
      agent: assistant,
      input: { message: "Greet Ada" },
      threadId: "test:assistant",
      tools: { "hello.lookup": lookup },
      engine: { invoke: async () => ({ message: "Hello, Ada!" }) },
    }),
  ).resolves.toEqual({ answer: "Hello from the offline LangChain model." });
});
