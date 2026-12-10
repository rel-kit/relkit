/** Creates isolated native graph runtime flow fixtures; each caller owns the returned model, state and provider observations. */

import { Command, END, START, StateSchema } from "@langchain/langgraph";

import { s } from "relkit/schema";
import { defineGraph, defineGraphNode } from "../src/index.js";

export const limits = { maxSteps: 20, maxToolCalls: 5, timeoutMs: 10_000 };

export function parallelLoopFixture() {
  const state = new StateSchema({
    seed: s.number(),
    left: s.number().optional(),
    right: s.number().optional(),
    count: s.number().optional(),
    answer: s.number().optional(),
  });
  const nodes = parallelLoopNodes();
  const graph = defineGraph({
    id: "control-flow",
    state,
    input: s.object({ seed: s.number() }),
    output: s.object({ answer: s.number() }),
    nodes,
    edges: (edge) =>
      edge
        .addEdge(START, "left-node")
        .addEdge(START, "right-node")
        .addEdge(["left-node", "right-node"], "count-node")
        .addEdge("count-node", "route")
        .addEdge("finish", END),
    limits,
  });
  return graph;
}

export function parallelLoopNodes() {
  const left = defineGraphNode({
    id: "left-node",
    input: s.object({ seed: s.number() }),
    output: s.object({ left: s.number() }),
    handler: ({ seed }) => ({ left: seed + 1 }),
  });
  const right = defineGraphNode({
    id: "right-node",
    input: s.object({ seed: s.number() }),
    output: s.object({ right: s.number() }),
    handler: ({ seed }) => ({ right: seed + 2 }),
  });
  const count = defineGraphNode({
    id: "count-node",
    input: s.object({ left: s.number(), right: s.number(), count: s.number().optional() }),
    output: s.object({ count: s.number() }),
    handler: ({ count = 0 }) => ({ count: count + 1 }),
  });
  const route = defineGraphNode({
    id: "route",
    input: s.object({ left: s.number(), right: s.number(), count: s.number() }),
    output: s.object({ answer: s.number() }),
    ends: ["count-node", "finish"] as const,
    handler: ({ left, right, count }) =>
      new Command({
        update: { answer: left + right + count },
        goto: count < 2 ? ("count-node" as const) : ("finish" as const),
      }),
  });
  const finish = defineGraphNode({
    id: "finish",
    input: s.object({ answer: s.number() }),
    output: s.object({ answer: s.number() }),
    handler: ({ answer }) => ({ answer }),
  });
  return [left, right, count, route, finish] as const;
}
