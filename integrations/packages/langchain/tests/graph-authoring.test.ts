/** Exercises native graph authoring behavior through the integration owner, preserving the original assertions and scoped test fixtures. */

import { describe, expect, expectTypeOf, test } from "vitest";
import { END, START, StateSchema } from "@langchain/langgraph";
import { s } from "relkit/schema";
import { defineGraph, defineGraphNode } from "../src/index.js";
import { isAgentDescriptor } from "../src/define-agent-validation.js";
import { validateGraphRoute } from "../src/graph-edge-destinations.js";

const state = new StateSchema({
  orderId: s.string(),
  summary: s.string().optional(),
  approved: s.boolean().optional(),
  secret: s.string().optional(),
});
const lookup = defineGraphNode({
  id: "lookup",
  input: s.object({ orderId: s.string() }),
  output: s.object({ summary: s.string() }),
  handler: ({ orderId }) => ({ summary: `Order ${orderId}` }),
});
const review = defineGraphNode({
  id: "review",
  input: s.object({ summary: s.string() }),
  output: s.object({ approved: s.boolean() }),
  ends: [END] as const,
  handler: () => ({ approved: true }),
});
const limits = { maxSteps: 10, maxToolCalls: 10, timeoutMs: 10_000 };

describe("defineGraph", () => {
  test(
    "records a deterministic inspectable topology",
    caseRecordsADeterministicInspectableTopology,
  );

  test("preserves joins and conditional route labels", casePreservesJoinsAndConditionalRouteLabels);

  test(
    "rejects invalid nodes, routes, selections, and duplicate edges",
    caseRejectsInvalidNodesRoutesSelectionsAndDuplicate,
  );
});

if (false) {
  defineGraph({
    state,
    input: s.object({ orderId: s.string() }),
    output: s.object({ approved: s.boolean() }),
    nodes: [lookup, review],
    // @ts-expect-error Edge endpoints are inferred exclusively from nodes.
    edges: (edge) => edge.addEdge(START, "missing"),
    limits,
  });
  defineGraph({
    state,
    input: s.object({ orderId: s.string() }),
    output: s.object({ approved: s.boolean() }),
    // @ts-expect-error Duplicate literal node ids are rejected.
    nodes: [lookup, lookup],
    edges: (edge) => edge,
    limits,
  });
}

/** Verifies that records a deterministic inspectable topology.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function caseRecordsADeterministicInspectableTopology() {
  const input = s.object({ orderId: s.string() });
  const graph = defineGraph({
    id: "order-review",
    state,
    input,
    output: s.object({ approved: s.boolean() }),
    nodes: [lookup, review],
    edges: (edge) =>
      edge.addEdge(START, "lookup").addEdge("lookup", "review").addEdge("review", END),
    limits,
    connection: "default",
    client: { public: true, state: ["summary", "approved"] },
    controls: ["stop"],
  });
  expect(isAgentDescriptor(graph)).toBe(true);
  expect(graph.execution).toBe("graph");
  expect(graph.workflow).toEqual({
    version: 1,
    start: START,
    end: END,
    nodes: [
      expect.objectContaining({ id: "lookup", kind: "node", ends: [] }),
      expect.objectContaining({ id: "review", kind: "node", ends: [END] }),
    ],
    edges: [
      { kind: "edge", from: START, to: "lookup" },
      { kind: "edge", from: "lookup", to: "review" },
      { kind: "edge", from: "review", to: END },
    ],
  });
  expect(JSON.stringify(graph)).not.toContain("handler");
  expectTypeOf(graph.input).toEqualTypeOf<typeof input>();
}

/** Verifies that preserves joins and conditional route labels.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function casePreservesJoinsAndConditionalRouteLabels() {
  const graph = defineGraph({
    id: "parallel",
    state,
    input: s.object({ orderId: s.string() }),
    output: s.object({ approved: s.boolean() }),
    nodes: [lookup, review],
    edges: (edge) =>
      edge
        .addEdge(START, "lookup")
        .addEdge(START, "review")
        .addEdge(["lookup", "review"], "review")
        .addConditionalEdges("review", ({ approved }) => (approved ? "yes" : "no"), {
          yes: END,
          no: "lookup",
        }),
    limits,
  });
  expect(graph.workflow.edges).toContainEqual({
    kind: "join",
    from: ["lookup", "review"],
    to: "review",
  });
  expect(graph.workflow.edges).toContainEqual({
    kind: "conditional",
    from: "review",
    routes: [
      { label: "yes", to: END },
      { label: "no", to: "lookup" },
    ],
    dynamic: false,
  });
}

/** Verifies that rejects invalid nodes, routes, selections, and duplicate edges.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
function caseRejectsInvalidNodesRoutesSelectionsAndDuplicate() {
  const define = (
    nodes = [lookup, review] as const,
    edges: Parameters<typeof defineGraph>[0]["edges"] = (edge) => edge.addEdge(START, "lookup"),
  ) =>
    defineGraph({
      id: "invalid",
      state,
      input: s.object({ orderId: s.string() }),
      output: s.object({ approved: s.boolean() }),
      nodes,
      edges,
      limits,
    });
  expect(() => define([lookup, lookup] as never)).toThrow('Duplicate graph node "lookup"');
  expect(() => define(undefined, (edge) => edge.addEdge(START, "missing" as never))).toThrow(
    'Unknown graph node "missing"',
  );
  expect(() =>
    define(undefined, (edge) => edge.addEdge(START, "lookup").addEdge(START, "lookup")),
  ).toThrow("Duplicate graph edge");
  expect(() => define(undefined, (edge) => edge.addEdge(["lookup", "review"], END))).toThrow(
    "Graph join destination must be a node",
  );
  expect(() =>
    defineGraph({
      id: "bad-output",
      state,
      input: s.object({ orderId: s.string() }),
      output: s.object({ missing: s.string() }),
      nodes: [lookup],
      edges: (edge) => edge.addEdge(START, "lookup"),
      limits,
    }),
  ).toThrow('Graph output field "missing" is not in state');
  expect(() => validateGraphRoute("missing", new Set(["lookup", "review"]))).toThrow(
    'Unknown graph node "missing"',
  );
  expect(() => validateGraphRoute("review", new Set(["lookup", "review"]), { yes: END })).toThrow(
    'Unknown graph route label "review"',
  );
}
