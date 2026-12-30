/** A rejected node or edge is named as its author wrote it, never by its position in the graph. */
import { expect, test } from "vitest";
import { GRAPH_VERSION } from "../../src/contracts/index.js";
import { validateGraphShape } from "../../src/graph/index.js";

const source = { file: "src/support/agents/help.agent.ts", line: 3, column: 14 };
const agent = { kind: "agent", id: "support.help", source, toolIds: [] };

function rejection(nodes: readonly unknown[], edges: readonly unknown[] = []): string {
  try {
    validateGraphShape({ contractVersion: GRAPH_VERSION, nodes, edges });
  } catch (error) {
    return (error as Error).message;
  }

  return "";
}

test.each([
  [
    "an unresolved prompt",
    [{ ...agent, promptId: "unbound.prompt" }],
    [],
    'Agent "support.help" (src/support/agents/help.agent.ts): promptId is not a canonical identity.',
  ],
  [
    "a wrong field",
    [{ ...agent, toolIds: ["bad/id"] }],
    [],
    'Agent "support.help" (src/support/agents/help.agent.ts): toolIds[0] is invalid.',
  ],
  [
    "a node whose own ID is wrong",
    [{ ...agent, id: "" }],
    [],
    "Agent without an ID (src/support/agents/help.agent.ts) has an invalid kind or canonical id.",
  ],
  [
    "an edge",
    [agent],
    [{ kind: "uses-middleware", from: "support.help", to: "support.log", order: -1 }],
    'The "uses-middleware" link from "support.help" to "support.log" (src/support/agents/help.agent.ts): order is invalid.',
  ],
])("%s is named", (_name, nodes, edges, message) => {
  const found = rejection(nodes, edges);
  expect(found).toBe(message);
  expect(found).not.toMatch(/(?:nodes|edges)\[\d/u);
});
