/**
 * Targets authored by name (design D3) pass registry validation: an event function may name its
 * event, and a publisher may list the events it publishes by name, as `relkit migrate` writes them.
 */
import { GRAPH_VERSION } from "../../src/contracts/index.js";
import type { ApplicationGraph, GraphNode } from "../../src/graph/index.js";
import { expect, test } from "vitest";
import { defineEvent } from "../../src/events/define-event.js";
import { defineEventFunction } from "../../src/events/define-event-function.js";
import { defineFunction } from "../../src/functions/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import { validateTargets } from "../../src/engine/registry-validation.js";
import type { RegistryIssue } from "../../src/engine/registry.js";

const source = { file: "src/app.ts", line: 1, column: 1 } as const;
const placed = defineEvent({
  id: "orders.order-placed",
  version: 1,
  input: s.object({ orderId: s.string() }),
});
const place = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.void(),
  dependencies: { events: ["orders.orderPlaced"] },
  handler: () => {},
} as never);
const receipt = defineEventFunction({
  id: "receipts.on-placed",
  event: "orders.orderPlaced" as never,
  handler: () => {},
});
bindDescriptorIdentity(placed, "orders.order-placed");
bindDescriptorIdentity(place, "orders.place-order");
bindDescriptorIdentity(receipt, "receipts.on-placed");

const graph: ApplicationGraph = {
  contractVersion: GRAPH_VERSION,
  nodes: [
    { kind: "event", id: "orders.order-placed", source, version: 1, input: null },
    { kind: "function", id: "orders.place-order", source, invocationMode: "callable" },
    { kind: "function", id: "receipts.on-placed", source, invocationMode: "event-only" },
    {
      kind: "trigger",
      id: "relkit.event.receipts.on-placed.trigger",
      source,
      triggerType: "event",
      targetFunctionId: "receipts.on-placed",
      config: { eventId: "orders.order-placed", eventVersion: 1, delivery: "ephemeral" },
    },
  ] as unknown as GraphNode[],
  edges: [{ kind: "publishes-event", from: "orders.place-order", to: "orders.order-placed" }],
};

test("an event function naming its event and a publisher listing it by name are valid targets", () => {
  const issues: RegistryIssue[] = [];
  const targets = validateTargets(
    graph,
    { "orders.place-order": place, "receipts.on-placed": receipt },
    issues,
  );
  expect(issues).toEqual([]);
  expect(Object.keys(targets).sort()).toEqual(["orders.place-order", "receipts.on-placed"]);
});
