/** Constructs the restart graph with a shared native checkpointer and matching registration. */
import { Command, END, MemorySaver, START, StateSchema, interrupt } from "@langchain/langgraph";
import { defineGraph, defineGraphNode } from "@relkit/langchain";
import { type RegistrationPlan } from "../../src/graph/index.js";
import { s } from "../../src/schema/index.js";

export function reviewGraph(
  checkpointer: MemorySaver,
  entries: { review: number; finish: number },
) {
  const state = new StateSchema({
    orderId: s.string(),
    approved: s.boolean().optional(),
    result: s.string().optional(),
  });
  const review = defineGraphNode({
    id: "review",
    input: s.object({ orderId: s.string() }),
    output: s.object({ approved: s.boolean() }),
    resume: s.boolean(),
    ends: ["finish"] as const,
    handler: () => {
      entries.review += 1;
      const approved = interrupt({ question: "Approve?" }) as boolean;
      return new Command<unknown, { approved: boolean }, "finish">({
        update: { approved },
        goto: "finish",
      });
    },
  });
  const finish = defineGraphNode({
    id: "finish",
    input: s.object({ approved: s.boolean() }),
    output: s.object({ result: s.string() }),
    handler: ({ approved }) => {
      entries.finish += 1;
      return { result: approved ? "approved" : "rejected" };
    },
  });
  return defineGraph({
    id: "orders.restart",
    state,
    input: s.object({ orderId: s.string() }),
    output: s.object({ result: s.string() }),
    nodes: [review, finish],
    edges: (edge) => edge.addEdge(START, "review").addEdge("finish", END),
    checkpointer,
    limits: { maxSteps: 5, maxToolCalls: 1, timeoutMs: 2_000 },
    connection: "default",
    client: { authorize: () => true },
  });
}

export function graphPlan(workflow: unknown): RegistrationPlan {
  return {
    graphHash: "sha256:graph-restart",
    functions: [],
    httpTriggers: [],
    queues: [],
    schedules: [],
    eventTriggers: [],
    buckets: [],
    caches: [],
    tools: [],
    channels: [],
    middlewares: [],
    agents: [
      {
        kind: "agent",
        id: "orders.restart",
        source: { file: "graph.ts", line: 1, column: 1 },
        input: {},
        output: {},
        instructions: "",
        toolIds: [],
        limits: {},
        generatedFunction: {
          functionId: "relkit.agent.orders.restart.invoke",
          generated: true,
          generatedBy: "agent",
          agentId: "orders.restart",
        },
        profile: "default",
        stateProfile: "default",
        client: "protected",
        execution: "graph",
        workflow: workflow as never,
      },
    ],
  };
}
