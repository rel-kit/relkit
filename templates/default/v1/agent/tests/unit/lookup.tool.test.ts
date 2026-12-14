/** Checks lookup.tool through the supported public RelKit APIs. */
import { afterAll, expect, test } from "bun:test";
import { createTestApplication } from "@relkit/testing";
import config from "../../relkit.config.js";
import { lookup } from "@app/services/hello/tools/lookup.tool.js";
import { mcpDisabled, privateLookup } from "../fixtures/mcp-options.js";

// A tool names its function, and the name resolves once the application has started.
const testApp = await createTestApplication(config, { fakes: "all" });
afterAll(() => testApp.close());

test("defineTool reuses the greeting function", async () => {
  expect(lookup.sideEffect).toBe("read");
  expect(lookup.mcp).toBe(true);
  await expect(lookup.invoke({ name: "Ada" })).resolves.toEqual({
    message: "Hello, Ada!",
  });
});

test("MCP visibility can be disabled without disabling ordinary tool invocation", async () => {
  expect(privateLookup.mcp).toBe(false);
  expect(mcpDisabled.server?.mcp).toBe(false);
  await expect(privateLookup.invoke({ name: "Ada" })).resolves.toEqual({
    message: "Hello, Ada!",
  });
});
