/** Defines agent and tool guide ordering and source-backed relations to grouped agent/tool examples as pure catalog data. */
import type { ApiPackage } from "./documentation-catalog.js";

export const aiGuideGroup = {
  directory: "docs/build/agents",
  title: "Agents and tools",
  icon: "Bot",
  pages: [
    "index",
    "tools",
    "agents",
    "approvals",
    "mcp",
    "streaming",
    "graphs",
    "checkpoints",
    "deepagents",
    "adapters",
  ],
} as const;

export const aiGuideRelations = aiGuideGroup.pages.map((page) => ({
  path: `${aiGuideGroup.directory}/${page}`,
  api: [
    "agents",
    "agent-adapters",
    "integrations/langchain",
    "integrations/ai-sdk",
    "tools",
    "functions",
    "testing",
  ] satisfies readonly ApiPackage[],
  examples: [
    "templates/default/v1/agent/src/services/hello/agents/assistant.agent.ts",
    "templates/default/v1/agent/src/services/hello/tools/lookup.tool.ts",
  ],
}));
