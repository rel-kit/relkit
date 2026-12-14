/**
 * `defineEventFunction({ event })` takes the event's name or, as before, its stored ID (design D10):
 * both spellings consume the same event, and the stored ID warns when its name is spelled otherwise.
 */
import { expect, test } from "bun:test";
import { defineEvent, defineEventFunction } from "relkit/events";
import { s } from "relkit/schema";
import { NORMALIZE_CODES, normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const orderCreated = defineEvent({
  id: "orders.order-created",
  version: 1,
  input: s.object({ orderId: s.string() }),
});

/** The compiled consumer of `event`: its trigger's event and the diagnostics. */
function consume(event: string) {
  const consumer = defineEventFunction({
    id: "orders.send-receipt",
    event: event as never,
    handler: async () => {},
  });
  const result = normalizeCompilation({ descriptors: [orderCreated, consumer] });
  const trigger = result.graph?.nodes.find((node) => node.kind === "trigger") as
    { readonly config: { readonly eventId: string } } | undefined;
  const edges = (result.graph?.edges ?? []).map(({ kind, from, to }) => `${kind} ${from} ${to}`);
  return { eventId: trigger?.config.eventId, edges, codes: result.diagnostics.map((d) => d.code) };
}

test("the event's name consumes the event, with nothing reported", () => {
  const byName = consume("orders.orderCreated");
  expect(byName.eventId).toBe("orders.order-created");
  expect(byName.codes).toEqual([]);
});

test("the stored ID consumes the same event and warns that the name is spelled otherwise", () => {
  const byName = consume("orders.orderCreated");
  const byId = consume("orders.order-created");
  expect(byId.eventId).toBe(byName.eventId);
  expect(byId.edges).toEqual(byName.edges);
  expect(byId.codes).toEqual([NORMALIZE_CODES.eventIdReference]);
});

test("a stored ID that is its name is not reported", () => {
  const placed = defineEvent({ id: "orders.placed", version: 1, input: s.object({}) });
  const consumer = defineEventFunction({
    id: "orders.on-placed",
    event: "orders.placed" as never,
    handler: async () => {},
  });
  const result = normalizeCompilation({ descriptors: [placed, consumer] });
  expect(result.diagnostics).toEqual([]);
});

test("a name no event has is an unknown event", () => {
  expect(consume("orders.orderCreatd").codes).toContain(NORMALIZE_CODES.eventName);
});
