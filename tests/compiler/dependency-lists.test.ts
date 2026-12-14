/**
 * The list form of `dependencies` (design D3) gives the graph the edges the map form gives: each
 * listed name resolves to the descriptor whose stored ID has that name.
 */
import { describe, expect, test } from "bun:test";
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { defineService } from "relkit/services";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const schema = { $relkit: "schema", jsonSchema: { type: "object" } };
const ref = (kind: string, id: string, extra: Record<string, unknown> = {}) => ({
  kind,
  id,
  ref: { kind, id },
  ...extra,
});
const charge = ref("function", "billing.charge", { input: schema, output: schema });
const prices = ref("cache", "orders.prices", { key: schema, value: schema });
const placed = ref("event", "orders.placed", { version: 1, input: schema });
const receipt = ref("email", "orders.receipt");
const invoice = ref("pdf", "billing.invoice");
const invoices = ref("bucket", "billing.invoices");
const updates = ref("channel", "orders.updates");

/** A function in `orders` declaring the dependencies in either form. */
function place(dependencies: Record<string, unknown>) {
  return ref("function", "orders.place", { input: schema, output: schema, dependencies });
}

const lists = {
  functions: ["billing.charge"],
  cache: ["orders.prices"],
  events: ["orders.placed"],
  emails: ["orders.receipt"],
  pdfs: ["billing.invoice"],
  buckets: ["billing.invoices"],
  channels: ["orders.updates"],
};
const maps = {
  functions: { charge },
  cache: { prices },
  events: { placed },
  emails: { receipt },
  pdfs: { invoice },
  buckets: { invoices },
  channels: { updates },
};

/** The dependency edges leaving `orders.place`, sorted. */
function edges(dependencies: Record<string, unknown>) {
  const result = normalizeCompilation({
    descriptors: [charge, prices, placed, receipt, invoice, invoices, updates, place(dependencies)],
    projectRoot: "/workspace/app",
  });
  return result.graph.edges
    .filter((edge) => edge.from === "orders.place")
    .map(({ kind, to }) => `${kind} ${to}`)
    .sort();
}

describe("dependency lists in the graph", () => {
  test("a list gives the edges the map form gives", () => {
    const fromMaps = edges(maps);
    expect(fromMaps).toEqual([
      "calls-function billing.charge",
      "publishes-event orders.placed",
      "triggers-channel orders.updates",
      "uses-bucket billing.invoices",
      "uses-cache orders.prices",
      "uses-email orders.receipt",
      "uses-pdf billing.invoice",
    ]);
    expect(edges(lists)).toEqual(fromMaps);
  });

  test("a name nothing has gives no edge", () => {
    expect(edges({ cache: ["orders.pricez"] })).toEqual([]);
  });

  test("a whole service from outside gives the functions it lists", () => {
    const fn = (id: string) =>
      defineFunction({ id, input: s.object({}), output: s.object({}), handler: () => ({}) });
    const chargeCard = fn("billing.chargeCard");
    const refundCard = fn("billing.refundCard");
    const audit = fn("billing.audit");
    const billing = defineService({
      id: "billing",
      functions: { chargeCard, refundCard },
    } as never);
    const result = normalizeCompilation({
      descriptors: [chargeCard, refundCard, audit, billing, place({ functions: ["billing"] })],
      projectRoot: "/workspace/app",
    });
    const calls = result.graph.edges
      .filter((edge) => edge.from === "orders.place" && edge.kind === "calls-function")
      .map((edge) => edge.to)
      .sort();
    expect(calls).toEqual(["billing.chargeCard", "billing.refundCard"]);
  });

  test("a whole service of its own gives every other member", () => {
    const rates = ref("cache", "orders.rates", { key: schema, value: schema });
    const other = ref("cache", "billing.cards", { key: schema, value: schema });
    const helper = ref("function", "orders.helper", { input: schema, output: schema });
    const result = normalizeCompilation({
      descriptors: [
        prices,
        rates,
        other,
        helper,
        place({ cache: ["orders"], functions: ["orders"] }),
      ],
      projectRoot: "/workspace/app",
    });
    const fromPlace = result.graph.edges
      .filter((edge) => edge.from === "orders.place")
      .map(({ kind, to }) => `${kind} ${to}`)
      .sort();
    expect(fromPlace).toEqual([
      "calls-function orders.helper",
      "uses-cache orders.prices",
      "uses-cache orders.rates",
    ]);
  });
});
