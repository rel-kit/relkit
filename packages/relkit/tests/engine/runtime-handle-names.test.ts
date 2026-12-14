/**
 * The handle nests caches, buckets, channels and agents by service and name (design D13), beside the
 * earlier keys by stored ID. Both forms reach the same client, an agent stored as
 * `orders.order-support` is called at `agents.orders.orderSupport`, and an unknown key still throws.
 */
import { describe, expect, test } from "vitest";
import { createRuntimeHandle } from "../../src/engine/runtime-handle.js";
import { DependencyAccessError } from "../../src/engine/dependency-errors.js";

type Clients = Record<string, Record<string, Record<string, unknown>>>;

/** A handle with one cache and one agent, recording agent calls by function ID. */
function handle() {
  const calls: unknown[] = [];
  const relkit = createRuntimeHandle({
    services: {},
    invoke: async (functionId, input) => {
      calls.push([functionId, input]);
      return { answer: "ok" };
    },
    descriptors: {
      cache: { "orders.prices": { ref: { kind: "cache", id: "orders.prices" } } },
      agents: { "orders.order-support": { ref: { kind: "agent", id: "orders.order-support" } } },
    },
    sources: { cache: { "orders.prices": { get: async () => 7 } } },
  });
  return { relkit: relkit as never as Clients, calls };
}

describe("caches, buckets, channels and agents in the handle", () => {
  test("both forms reach the same cache client", async () => {
    const { relkit } = handle();
    const nested = relkit.cache!.orders!.prices;
    expect(nested).toBe(relkit.cache!["orders.prices"]);
    expect(await (nested as { get: (key: string) => Promise<unknown> }).get("sku")).toBe(7);
  });

  test("an agent stored as orders.order-support is called as agents.orders.orderSupport", async () => {
    const { relkit, calls } = handle();
    const agent = relkit.agents!.orders!.orderSupport as (input: unknown) => Promise<unknown>;
    expect(agent).toBe(relkit.agents!["orders.order-support"]);
    expect(await agent({ message: "hi" })).toEqual({ answer: "ok" });
    expect(calls).toEqual([["relkit.agent.orders.order-support.invoke", { message: "hi" }]]);
  });

  test("an unknown service or name throws as an unknown ID does", () => {
    const { relkit } = handle();
    expect(() => relkit.cache!.billing).toThrow(DependencyAccessError);
    expect(() => relkit.cache!.orders!.labels).toThrow(DependencyAccessError);
    expect(() => relkit.agents!["orders.unknown"]).toThrow(DependencyAccessError);
  });

  test("a handle bound to a session nests the same way", () => {
    const { relkit } = handle();
    const as = (relkit as never as { as: (session: unknown) => Clients }).as({ user: {} });
    expect(as.cache!.orders!.prices).toBeDefined();
    expect(Object.keys(as.agents!)).toEqual(["orders.order-support", "orders"]);
  });

  test("two IDs that give one name are reached by ID only", () => {
    const relkit = createRuntimeHandle({
      services: {},
      invoke: async () => undefined,
      descriptors: {
        cache: {
          "orders.rate-limits": { ref: { kind: "cache", id: "orders.rate-limits" } },
          "orders.rate_limits": { ref: { kind: "cache", id: "orders.rate_limits" } },
          "orders.prices": { ref: { kind: "cache", id: "orders.prices" } },
        },
      },
      sources: {
        cache: { "orders.rate-limits": {}, "orders.rate_limits": {}, "orders.prices": {} },
      },
    }) as never as Clients;
    expect(relkit.cache!["orders.rate-limits"]).toBeDefined();
    expect(relkit.cache!.orders!.prices).toBe(relkit.cache!["orders.prices"]);
    expect(() => relkit.cache!.orders!.rateLimits).toThrow(DependencyAccessError);
  });

  test("an ID spelled as a service is not nested; both stay reachable by ID", () => {
    const handle = createRuntimeHandle({
      services: {},
      invoke: async () => undefined,
      descriptors: {
        cache: {
          orders: { ref: { kind: "cache", id: "orders" } },
          "orders.prices": { ref: { kind: "cache", id: "orders.prices" } },
        },
      },
      sources: { cache: { orders: { own: 1 }, "orders.prices": { own: 2 } } },
    });
    const cache = handle.cache as unknown as Record<string, unknown>;
    expect(cache["orders.prices"]).toBeDefined();
    expect(cache.orders).toBe(cache["orders"]);
    expect((cache.orders as Record<string, unknown>).prices).toBeUndefined();
  });
});
