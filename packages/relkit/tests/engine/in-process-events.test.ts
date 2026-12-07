/**
 * An event profile without a binding runs on the in-process provider: publication runs the
 * ephemeral functions of the event, and a durable function is refused rather than downgraded.
 */
import { GRAPH_VERSION } from "../../src/contracts/index.js";
import type { ApplicationGraph, GraphNode } from "../../src/graph/index.js";
import { expect, test } from "vitest";
import { createProviderRegistry } from "../../src/engine/provider-registry.js";
import { createInProcessEventProvider } from "../../src/engine/in-process-events.js";
import type { EventTriggerBinding } from "../../src/engine/materialize-events.types.js";

const source = { file: "src/app.ts", line: 1, column: 1 } as const;

const event: GraphNode = {
  kind: "event",
  id: "orders.placed",
  source,
  version: 1,
  input: null,
  profile: "default",
};

/**
 * Builds an event trigger node of the given delivery.
 * @param delivery - Trigger delivery.
 * @returns The trigger node.
 */
function trigger(delivery: "ephemeral" | "durable"): GraphNode {
  return {
    kind: "trigger",
    id: `relkit.event.${delivery}.trigger`,
    source,
    triggerType: "event",
    targetFunctionId: delivery,
    config: { eventId: "orders.placed", eventVersion: 1, delivery, profile: "default" },
  } as GraphNode;
}

/**
 * Builds a graph without provider bindings.
 * @param nodes - Event and trigger nodes.
 * @returns The graph.
 */
function graph(nodes: readonly GraphNode[]): ApplicationGraph {
  return { contractVersion: GRAPH_VERSION, appId: "in-process", nodes: [...nodes], edges: [] };
}

/**
 * Builds a trigger binding that records its invocations.
 * @param delivery - Trigger delivery.
 * @param seen - Receives each payload.
 * @returns The binding.
 */
function binding(delivery: "ephemeral" | "durable", seen: unknown[]): EventTriggerBinding {
  return {
    id: `relkit.event.${delivery}.trigger`,
    source,
    targetFunctionId: delivery,
    eventId: "orders.placed",
    eventVersion: 1,
    delivery,
    profile: "default",
    invoke: async (envelope) => {
      seen.push(envelope.payload);
    },
  };
}

const context = {
  operation: "publish" as const,
  eventId: "orders.placed",
  version: 1,
  signal: new AbortController().signal,
  profile: "default",
};

test("an event and its ephemeral function resolve to the in-process provider", async () => {
  const registry = await createProviderRegistry({
    generationId: "generation.in-process",
    graph: graph([event, trigger("ephemeral")]),
    runtimeIntegrationModules: [],
  });
  const handle = registry.resolve("event", "default");
  expect(handle.binding.adapter.adapterId).toBe("in-process-events");
  expect(registry.requirements).toEqual([]);
  await registry.release();
});

test("publication runs each ephemeral function of the event once and keeps nothing", async () => {
  const seen: unknown[] = [];
  const events = createInProcessEventProvider();
  await events.registerTrigger(binding("ephemeral", seen));
  const result = await events.publish({ orderId: "o-1" }, {}, context);
  await Promise.resolve();
  expect(result).toMatchObject({ accepted: true, eventId: "orders.placed", version: 1 });
  expect(seen).toEqual([{ orderId: "o-1" }]);
  await events.publish({ orderId: "o-2" }, {}, { ...context, eventId: "orders.other" });
  expect(seen).toEqual([{ orderId: "o-1" }]);
});

test("a durable function is not downgraded", async () => {
  await expect(
    createProviderRegistry({
      generationId: "generation.durable",
      graph: graph([event, trigger("durable")]),
      runtimeIntegrationModules: [],
    }),
  ).rejects.toThrow("has no event.default binding");
  expect(() => createInProcessEventProvider().registerTrigger(binding("durable", []))).toThrow(
    'event function "durable" is durable and needs a Postgres database',
  );
});
