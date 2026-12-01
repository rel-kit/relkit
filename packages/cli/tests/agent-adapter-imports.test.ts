/**
 * An application installs only the adapter its agents name: the check requires `@relkit/ai-sdk` for
 * agents on `aiSdk()`, and `@relkit/langchain` only for an agent on `langchain()` or a graph workflow.
 */
import { expect, test } from "bun:test";
import {
  agentAdapterPackages,
  sourceIntegrationCandidates,
  sourceIntegrationImports,
} from "../src/commands/check-dependencies.js";

const root = "/app";
const aiSdkAgent = {
  fileName: "src/services/hello/agents/assistant.agent.ts",
  text: [
    'import { defineAgent } from "relkit/agents";',
    'import { aiSdk } from "@relkit/ai-sdk";',
    'export default defineAgent({ runtime: aiSdk(), instructions: "Answer." } as never);',
  ].join("\n"),
};
const config = { fileName: "relkit.config.ts", text: "export default {};" };

test("an application whose agents use aiSdk() is not required to install @relkit/langchain", () => {
  const candidates = sourceIntegrationCandidates(root, [config, aiSdkAgent]);
  const imports = sourceIntegrationImports(root, candidates);
  expect([...imports.imports, ...imports.applicationImports]).toContain("@relkit/ai-sdk");
  expect([...imports.imports, ...imports.applicationImports]).not.toContain("@relkit/langchain");
});

test("the packages an application needs follow the adapters its agents name", () => {
  const agent = (integrationId?: string) => ({
    kind: "agent",
    metadata:
      integrationId === undefined
        ? {}
        : { runtime: { kind: "agent-runtime", integrationId, adapterId: integrationId } },
  });
  expect(agentAdapterPackages([agent("ai-sdk"), agent("ai-sdk")])).toEqual(["@relkit/ai-sdk"]);
  expect(agentAdapterPackages([agent("ai-sdk"), agent("langchain")])).toEqual([
    "@relkit/ai-sdk",
    "@relkit/langchain",
  ]);
  // A graph workflow names no adapter and runs on LangChain.
  expect(agentAdapterPackages([agent()])).toEqual(["@relkit/langchain"]);
  expect(agentAdapterPackages([{ kind: "function" }])).toEqual([]);
});
