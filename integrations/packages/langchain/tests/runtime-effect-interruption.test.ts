/** Exercises native runtime effect interruption behavior through the integration owner, preserving the original assertions and scoped test fixtures. */
import { defineAgent } from "relkit/agents";
import { langchain } from "../src/adapter.js";
import { Effect, Layer } from "effect";
import { expect, test } from "vitest";
import { s } from "relkit/schema";
import { END, START, StateSchema } from "@langchain/langgraph";
import { defineGraph } from "../src/define-graph.js";
import { defineGraphNode } from "../src/define-graph-node.js";
import { invokeAgentEffect } from "../src/agent-invocation.js";
import { AgentExecution } from "../src/runtime-service.js";

test("interrupting the exported invocation Effect aborts active model work", async () => {
  const { agent, started, aborted, markStarted, markAborted } = modelInterruptionFixture();
  const layer = Layer.succeed(AgentExecution, {
    resolveModel: async () => ({
      id: "test",
      model: "test",
      maxInputBytes: 1024,
      maxOutputBytes: 1024,
    }),
    runLoop: async (_options, _model, _modelId, signal) =>
      new Promise<never>((_resolve, reject) => {
        markStarted();
        const stop = () => {
          markAborted();
          reject(new Error("interrupted"));
        };
        if (signal.aborted) stop();
        else signal.addEventListener("abort", stop, { once: true });
      }),
    invokeGraph: async () => undefined,
    randomUUID: () => "test-id",
  });
  const controller = new AbortController();
  const pending = Effect.runPromise(
    Effect.provide(
      invokeAgentEffect({
        agent,
        input: { question: "Hi" },
        tools: {},
        engine: { invoke: async () => undefined },
      }),
      layer,
    ),
    { signal: controller.signal },
  );

  await started;
  controller.abort();
  await expect(pending).rejects.toThrow();
  await aborted;
});

test("interrupting a graph invocation Effect aborts the supplied graph service", async () => {
  const graph = graphInterruptionFixture();
  let markStarted = () => {};
  let markAborted = () => {};
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const aborted = new Promise<void>((resolve) => {
    markAborted = resolve;
  });
  const layer = Layer.succeed(AgentExecution, {
    resolveModel: async () => {
      throw new Error("unexpected model resolution");
    },
    runLoop: async () => {
      throw new Error("unexpected loop");
    },
    invokeGraph: async (options) =>
      new Promise<never>((_resolve, reject) => {
        markStarted();
        const stop = () => {
          markAborted();
          reject(new Error("interrupted"));
        };
        if (options.signal?.aborted) stop();
        else options.signal?.addEventListener("abort", stop, { once: true });
      }),
    randomUUID: () => "test-id",
  });
  const controller = new AbortController();
  const pending = Effect.runPromise(
    Effect.provide(
      invokeAgentEffect({
        agent: graph,
        input: { question: "Hi" },
        tools: {},
        engine: { invoke: async () => undefined },
      }),
      layer,
    ),
    { signal: controller.signal },
  );
  await started;
  controller.abort();
  await expect(pending).rejects.toThrow();
  await aborted;
});

/** Constructs the native model interruption fixture once for its owning case, preserving callback and resource identity.
 * @returns The unchanged native descriptors and directly observed fixture values.
 */
function modelInterruptionFixture() {
  let markStarted = () => {};
  let markAborted = () => {};
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const aborted = new Promise<void>((resolve) => {
    markAborted = resolve;
  });
  const agent = defineAgent({
    id: "test.interrupt",
    runtime: langchain(),
    input: s.object({ question: s.string() }),
    output: s.object({ answer: s.string() }),
    model: "test",
    instructions: "Answer questions.",
    tools: [],
    limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 10_000 },
  });
  return { agent, started, aborted, markStarted, markAborted };
}

/** Constructs the native graph interruption fixture once for its owning case, preserving callback and resource identity.
 * @returns The unchanged native descriptors and directly observed fixture values.
 */
function graphInterruptionFixture() {
  const node = defineGraphNode({
    id: "respond",
    input: s.object({ question: s.string() }),
    output: s.object({ answer: s.string() }),
    handler: ({ question }) => ({ answer: question }),
  });
  const graph = defineGraph({
    id: "interrupt.graph",
    state: new StateSchema({ question: s.string(), answer: s.string().optional() }),
    input: s.object({ question: s.string() }),
    output: s.object({ answer: s.string() }),
    nodes: [node],
    edges: (edge) => edge.addEdge(START, "respond").addEdge("respond", END),
    limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 10_000 },
  });
  return graph;
}
