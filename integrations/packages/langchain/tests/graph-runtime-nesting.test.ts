/** Exercises native graph runtime nesting behavior through the integration owner, preserving the original assertions and scoped test fixtures. */

import { describe, expect, test } from "vitest";
import {
  Command,
  END,
  ReducedValue,
  START,
  Send,
  StateGraph,
  StateSchema,
} from "@langchain/langgraph";
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { defineGraph, defineGraphNode, invokeAgent } from "../src/index.js";

const limits = { maxSteps: 20, maxToolCalls: 5, timeoutMs: 10_000 };
const unusedEngine = {
  invoke: () => Promise.reject(new Error("Unexpected function invocation")),
};

describe("native graph runtime", () => {
  test("supports Send fan-out with native reducers", caseSupportsSendFanOutWithNativeReducers);

  test("supports nested graphs and Command.PARENT", caseSupportsNestedGraphsAndCommandPARENT);

  test("matches direct native sequential execution", caseMatchesDirectNativeSequentialExecution);
});

/** Verifies that supports Send fan-out with native reducers.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
async function caseSupportsSendFanOutWithNativeReducers() {
  const state = new StateSchema({
    items: s.array(s.number()),
    item: s.number().optional(),
    results: new ReducedValue(s.array(s.number()).default([]), {
      inputSchema: s.number(),
      reducer: (current = [], next) => [...current, next],
    }),
  });
  const worker = defineGraphNode({
    id: "worker",
    input: s.object({ item: s.number() }),
    output: s.object({ results: s.number() }),
    handler: ({ item }) => ({ results: item * 2 }),
  });
  const graph = defineGraph({
    id: "send",
    state,
    input: s.object({ items: s.array(s.number()) }),
    output: s.object({ results: s.array(s.number()) }),
    nodes: [worker],
    edges: (edge) =>
      edge
        .addConditionalEdges(START, ({ items }) =>
          items.map((item) => new Send("worker", { item })),
        )
        .addEdge("worker", END),
    limits,
  });
  const result = await invokeAgent({
    agent: graph,
    input: { items: [1, 2, 3] },
    tools: {},
    engine: unusedEngine,
  });
  expect(result).toEqual({ results: [2, 4, 6] });
}

/** Verifies that supports nested graphs and Command.PARENT.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
async function caseSupportsNestedGraphsAndCommandPARENT() {
  const state = new StateSchema({ value: s.number(), answer: s.number().optional() });
  const exit = defineGraphNode({
    id: "child-exit",
    input: s.object({ value: s.number() }),
    output: s.object({ answer: s.number() }),
    handler: ({ value }) =>
      new Command({ graph: Command.PARENT, update: { answer: value + 1 }, goto: "after" }),
  });
  const child = defineGraph({
    id: "child",
    state,
    input: s.object({ value: s.number() }),
    output: s.object({ answer: s.number() }),
    nodes: [exit],
    edges: (edge) => edge.addEdge(START, "child-exit").addEdge("child-exit", END),
    limits,
  });
  const after = defineGraphNode({
    id: "after",
    input: s.object({ answer: s.number() }),
    output: s.object({ answer: s.number() }),
    handler: ({ answer }) => ({ answer: answer * 2 }),
  });
  const childNode = child.asGraphNode({ id: "nested", ends: ["after"] });
  const parent = defineGraph({
    id: "parent",
    state,
    input: s.object({ value: s.number() }),
    output: s.object({ answer: s.number() }),
    nodes: [childNode, after],
    edges: (edge) => edge.addEdge(START, "nested").addEdge("after", END),
    limits,
  });
  expect(parent.workflow.nodes[0]).toEqual(
    expect.objectContaining({ kind: "subgraph", workflow: child.workflow }),
  );
  await expect(
    invokeAgent({ agent: parent, input: { value: 4 }, tools: {}, engine: unusedEngine }),
  ).resolves.toEqual({ answer: 10 });
}

/** Verifies that matches direct native sequential execution.
 * @returns Completion after fixture assertions and owned cleanup settle.
 */
async function caseMatchesDirectNativeSequentialExecution() {
  const state = new StateSchema({ value: s.number(), answer: s.number().optional() });
  const node = defineGraphNode({
    id: "run",
    input: s.object({ value: s.number() }),
    output: s.object({ answer: s.number() }),
    handler: ({ value }) => ({ answer: value + 1 }),
  });
  const graph = defineGraph({
    id: "parity",
    state,
    input: s.object({ value: s.number() }),
    output: s.object({ answer: s.number() }),
    nodes: [node],
    edges: (edge) => edge.addEdge(START, "run").addEdge("run", END),
    limits,
  });
  const native = new StateGraph({ state })
    .addNode("run", ({ value }) => ({ answer: value + 1 }))
    .addEdge(START, "run")
    .addEdge("run", END)
    .compile();
  const [relkit, direct] = await Promise.all([
    invokeAgent({ agent: graph, input: { value: 4 }, tools: {}, engine: unusedEngine }),
    native.invoke({ value: 4 }),
  ]);
  expect(relkit).toEqual({ answer: direct.answer });
}
