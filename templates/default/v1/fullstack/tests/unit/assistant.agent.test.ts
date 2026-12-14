/** Checks assistant.agent through the supported public RelKit APIs. */
import { afterAll, expect, test } from "bun:test";
import { invokeAgent } from "@relkit/langchain";
import { createTestApplication } from "@relkit/testing";
import config from "../../relkit.config.js";
import { assistant } from "@app/services/hello/agents/assistant.agent.js";
import { lookup } from "@app/services/hello/tools/lookup.tool.js";

// The assistant names its tool and the tool its function: the names resolve once the app starts.
const testApp = await createTestApplication(config, { fakes: "all" });
afterAll(() => testApp.close());

test("assistant runs with native todo middleware and the offline model", async () => {
  expect(assistant.client?.state).toEqual(["todos"]);
  expect(assistant.middleware.map((middleware) => middleware.name)).toEqual(["todoListMiddleware"]);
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
