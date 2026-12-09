/** Checks AI learning, selected MCP exposure and native approval boundaries. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { aiGuideGroup } from "../scripts/ai-guide-catalog.js";
import { guideGroups } from "../scripts/guide-catalog.js";

const content = resolve(import.meta.dir, "../content");

test("places AI beside Caching and keeps practical table-of-contents headings", async () => {
  expect(guideGroups.map(({ directory }) => directory).slice(0, 11)).toEqual([
    "docs/learn",
    "docs/learn/concepts",
    "docs/build/services",
    "docs/build/routes",
    "docs/build/events",
    "docs/build/jobs",
    "docs/build/database",
    "docs/build/auth",
    "docs/build/buckets",
    "docs/build/cache",
    "docs/build/agents",
  ]);
  expect((await import("../content/docs/build/agents/meta.js")).default).toMatchObject({
    title: "Agents and tools",
    pages: aiGuideGroup.pages,
  });

  for (const page of aiGuideGroup.pages) {
    const source = await Bun.file(resolve(content, `docs/build/agents/${page}.mdx`)).text();
    expect((source.match(/^## .+$/gm) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(source).not.toContain("/_snippets/generated/related/");
  }

  for (const page of ["agents", "tools", "approvals"]) {
    expect(await Bun.file(resolve(content, `resources-ai/${page}.mdx`)).exists()).toBe(false);
  }
});

test("documents an existing-app tutorial and MCP's exposure and approval boundaries", async () => {
  const tutorial = await Bun.file(resolve(content, "guides/ai/build-an-offline-agent.mdx")).text();
  expect(tutorial).toContain("existing RelKit app");
  expect(tutorial).not.toContain("create-relkit");
  expect(tutorial).toContain("tests/unit/assistant.agent.test.ts");
  expect(tutorial).toContain("web/app/agent-config.ts");
  expect(tutorial).toContain("caller-owned thread IDs");

  const mcp = await Bun.file(resolve(content, "docs/build/agents/mcp.mdx")).text();
  expect(mcp).toContain("Streamable HTTP");
  expect(mcp).toContain("The endpoint is opt-in");
  expect(mcp).toContain("When the endpoint is enabled");
  expect(mcp).toContain("defaults to disabled");
  expect(mcp).toContain("mcp: false");
  expect(mcp).toContain("explicit `timeoutMs`");
  expect(mcp).toContain("--method tools/call");
  expect(mcp).toContain("does not limit which tools MCP clients");
  expect(mcp).toMatch(/RELKIT_MCP_APPROVAL_REQUIRED[^)]*\)\s+without running the\s+function/);
});

test("explains native agent foundations, inherited schemas, callbacks, and streaming", async () => {
  const read = (page: string) => Bun.file(resolve(content, `docs/build/agents/${page}.mdx`)).text();
  expect(await read("index")).toContain("`langchain()` from `@relkit/langchain`");
  expect(await read("index")).toContain("DeepAgents");
  expect(await read("agents")).toContain("assistant.agent.ts");
  expect(await read("agents")).toContain("stable business thread ID");
  expect(await read("tools")).toContain("hello/functions/hello.function.ts");
  expect(await read("tools")).toMatch(/inherits both\s+from `target`/);
  const approvals = await read("approvals");
  expect(approvals).toContain("cancel-order-with-approval.ts#approval-callback");
  expect(approvals).toContain("tool-approvals.test.ts#sync-approvals");
  expect(approvals).toContain("The tool's `approval` policy is not a function");
  const mcp = await read("mcp");
  expect(mcp).toContain("mcp-options.ts#private-tool");
  expect(mcp).toContain("mcp-options.ts#disable-mcp");
});

test("documents native compatibility, typed state, graphs, persistence, and resume", async () => {
  const native = await Bun.file(resolve(content, "docs/modules/ai/native-runtime.mdx")).text();
  expect(native).toContain("/_snippets/generated/installations/agent.mdx");
  expect(native).toContain("/docs/build/agents/deepagents");
  expect(native).toContain("explicit dynamic");
  expect(native).toContain("order-support.agent.ts");
  const deep = await Bun.file(resolve(content, "docs/build/agents/deepagents.mdx")).text();
  expect(deep).toContain("/_snippets/generated/installations/deep-agent.mdx");
  expect(deep).toContain("RELKIT_DEEPAGENTS_UNAVAILABLE");
  expect(deep).toContain("examples/agents/deepagents/research.agent.test.ts#interrupt");
  expect(deep).toContain("never calls a saver's or a store's `.setup()`");
  const installation = await Bun.file(
    resolve(content, "_snippets/generated/installations/agent.mdx"),
  ).text();
  expect(installation).toContain("@relkit/langchain@");
  expect(installation).toContain("langsmith@");
  expect(native).not.toContain("runtime dependencies of `relkit/agents`");

  const graph = await Bun.file(resolve(content, "docs/build/agents/graphs.mdx")).text();
  expect(graph).toContain("order-review.agent.ts");
  expect(graph).toContain("caller-owned `threadId`");
  const persistence = await Bun.file(resolve(content, "docs/build/agents/persistence.mdx")).text();
  expect(persistence).toContain("defineCheckpointerDb");
  expect(persistence).toContain("never calls driver `.setup()`");
  expect(persistence).toContain("borrowed by default");
  expect(graph).toContain("{ resume: true }");
});
