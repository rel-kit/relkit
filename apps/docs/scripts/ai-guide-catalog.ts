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
    "persistence",
    "deepagents",
    "adapters",
  ],
} as const;

/** Agent pages still under `docs/modules/ai`, listed at the end of the Agents and tools sidebar
 * group until P2-10 moves them: the LangChain page and the AI SDK page become integration pages, and
 * the adapter authoring page joins the Author a provider pair. */
export const aiInterimGroup = {
  directory: "docs/modules/ai",
  title: "Agents and tools",
  icon: "Bot",
  pages: ["native-runtime", "ai-sdk", "author-an-agent-adapter"],
} as const;

export const aiGuideRelations = [
  ...aiGuideGroup.pages.map((page) => `${aiGuideGroup.directory}/${page}`),
  ...aiInterimGroup.pages.map((page) => `${aiInterimGroup.directory}/${page}`),
].map((path) => ({
  path,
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
