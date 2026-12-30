/**
 * `relkit check` on the list form (design D6): a name of another service must be one it lists, and a
 * name must name a descriptor of its kind.
 */
import { describe, expect, test } from "bun:test";
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import { defineService } from "relkit/services";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const fn = (id: string, dependencies?: Record<string, unknown>) =>
  defineFunction({
    id,
    input: s.object({}),
    output: s.object({}),
    ...(dependencies === undefined ? {} : { dependencies: dependencies as never }),
    handler: () => ({}),
  });
const createOrder = fn("orders.createOrder");
const priceOrder = fn("orders.priceOrder");
const orders = defineService({ id: "orders", functions: { createOrder } });
const prices = { kind: "cache", id: "orders.prices", ref: { kind: "cache", id: "orders.prices" } };

/** The diagnostics of one function's list, with the codes given. */
function findings(caller: ReturnType<typeof fn>, code: string) {
  return normalizeCompilation({
    descriptors: [createOrder, priceOrder, orders, prices, caller],
    projectRoot: "/workspace/app",
  }).diagnostics.filter((diagnostic) => diagnostic.code === code);
}

describe("RELKIT_DEPENDENCY_PRIVATE", () => {
  test("another service's internal function fails the check", () => {
    const [finding, ...rest] = findings(
      fn("billing.charge", { functions: ["orders.priceOrder"] }),
      "RELKIT_DEPENDENCY_PRIVATE",
    );
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ severity: "error", descriptorId: "billing.charge" });
    expect(finding?.message).toContain("orders.priceOrder");
    expect(finding?.message).toContain("orders");
    expect(finding?.suggestion).toContain('Add "orders.priceOrder" to the functions of');
  });

  test("a function the other service lists passes", () => {
    expect(
      findings(
        fn("billing.charge", { functions: ["orders.createOrder"] }),
        "RELKIT_DEPENDENCY_PRIVATE",
      ),
    ).toEqual([]);
  });

  test("the same dependency inside its own service passes", () => {
    expect(
      findings(
        fn("orders.placeOrder", { functions: ["orders.priceOrder"], cache: ["orders.prices"] }),
        "RELKIT_DEPENDENCY_PRIVATE",
      ),
    ).toEqual([]);
  });

  test("another service's cache, one by one or whole, fails the check", () => {
    const one = findings(
      fn("billing.charge", { cache: ["orders.prices"] }),
      "RELKIT_DEPENDENCY_PRIVATE",
    );
    const whole = findings(
      fn("billing.charge", { cache: ["orders"] }),
      "RELKIT_DEPENDENCY_PRIVATE",
    );
    expect(one).toHaveLength(1);
    expect(whole).toHaveLength(1);
  });
});

describe("names that name nothing", () => {
  test("a wrong name and an unknown service are RELKIT_MISSING_TARGET", () => {
    const missing = findings(
      fn("billing.charge", { cache: ["orders.pricez"], functions: ["shipping"] }),
      "RELKIT_MISSING_TARGET",
    );
    expect(missing.map((diagnostic) => diagnostic.message)).toEqual([
      '"orders.pricez" in cache names no cache.',
      '"shipping" in functions names no service.',
    ]);
  });
});

describe("RELKIT_DEPENDENCY_CYCLE", () => {
  const cycles = (descriptors: readonly unknown[]) =>
    normalizeCompilation({ descriptors, projectRoot: "/workspace/app" }).diagnostics.filter(
      (diagnostic) => diagnostic.code === "RELKIT_DEPENDENCY_CYCLE",
    );

  test("two functions that call each other fail once, with the path", () => {
    const found = cycles([
      fn("orders.ping", { functions: ["orders.pong"] }),
      fn("orders.pong", { functions: ["orders.ping"] }),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: "error" });
    expect(found[0]?.message).toContain("orders.ping -> orders.pong -> orders.ping");
  });

  test("a function that lists itself fails", () => {
    expect(cycles([fn("orders.walk", { functions: ["orders.walk"] })])).toHaveLength(1);
  });

  test("two services that list each other whole fail, and say to name the functions", () => {
    const place = fn("orders.place", { functions: ["billing"] });
    const charge = fn("billing.charge", { functions: ["orders"] });
    const found = cycles([
      place,
      charge,
      defineService({ id: "orders", functions: { place } }),
      defineService({ id: "billing", functions: { charge } }),
    ]);
    expect(found).toHaveLength(1);
    expect(found[0]?.suggestion).toContain("name the functions each one calls");
  });

  test("events are not calls", () => {
    const placed = {
      kind: "event",
      id: "orders.placed",
      version: 1,
      ref: { kind: "event", id: "orders.placed" },
    };
    expect(
      cycles([
        placed,
        fn("orders.ping", { events: ["orders.placed"] }),
        fn("orders.onPlaced", { functions: ["orders.ping"] }),
      ]),
    ).toEqual([]);
  });

  test("a return type does not lift a cycle", () => {
    const typed = defineFunction({
      id: "orders.typed",
      input: s.object({}),
      output: s.object({}),
      dependencies: { functions: ["orders.typed"] } as never,
      handler: (): Record<string, never> => ({}),
    });
    expect(cycles([typed])).toHaveLength(1);
  });
  test("a whole service leaves out its event-only functions, and naming one fails", () => {
    const onPlaced = {
      ...fn("orders.onPlaced", { functions: ["orders.ping"] }),
      invocationMode: "event-only",
    };
    const descriptors = [onPlaced, fn("orders.ping", { functions: ["orders"] })];
    expect(cycles(descriptors)).toEqual([]);
    const named = normalizeCompilation({
      descriptors: [
        onPlaced,
        fn("orders.ping"),
        fn("orders.call", { functions: ["orders.onPlaced"] }),
        { kind: "service", id: "orders", functions: ["orders.ping", "orders.onPlaced"] },
      ],
      projectRoot: "/workspace/app",
    }).diagnostics.filter(
      (diagnostic) => diagnostic.code === "RELKIT_EVENT_FUNCTION_TARGET_INVALID",
    );
    expect(named.map(({ message }) => message)).toEqual([
      "orders lists event-only function orders.onPlaced, which only its event runs.",
      "orders.call lists event-only function orders.onPlaced, which only its event runs.",
    ]);
  });

  test("a cycle through a map entry and a listed name fails", () => {
    const a = fn("orders.a", { functions: ["orders.b"] });
    const b = fn("orders.b", { functions: { a } });
    expect(cycles([a, b])).toHaveLength(1);
  });
  test("a hyphenated service is named in camelCase, inside and outside", () => {
    const pack = fn("order-fulfilment.pack", {
      functions: ["orderFulfilment"],
      cache: ["orderFulfilment"],
    });
    const ship = fn("order-fulfilment.ship", { functions: ["orderFulfilment.pack"] });
    const boxes = {
      kind: "cache",
      id: "order-fulfilment.boxes",
      ref: { kind: "cache", id: "order-fulfilment.boxes" },
    };
    const service = defineService({ id: "order-fulfilment", functions: { ship } });
    const caller = fn("orders.track", { functions: ["orderFulfilment"] });
    const result = normalizeCompilation({
      descriptors: [pack, ship, boxes, service, caller],
      projectRoot: "/workspace/app",
    });
    const codes = result.diagnostics.map(({ code }) => code);
    expect(codes).not.toContain("RELKIT_DEPENDENCY_PRIVATE");
    expect(codes).not.toContain("RELKIT_MISSING_TARGET");
    expect(codes.filter((code) => code === "RELKIT_DEPENDENCY_CYCLE")).toHaveLength(1);
    const calls = result.graph.edges.filter(({ kind }) => kind === "calls-function");
    expect(calls).toContainEqual(
      expect.objectContaining({ from: "orders.track", to: "order-fulfilment.ship" }),
    );
  });
});
