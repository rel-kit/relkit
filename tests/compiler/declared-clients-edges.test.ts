/**
 * Middleware, raw routes and channel guards that declare `dependencies` by name (design D9) get graph
 * edges through the same dependency edge code as functions, and resolve as from outside every service.
 */
import { describe, expect, test } from "bun:test";
import { defineFunction } from "relkit/functions";
import { defineChannel } from "relkit/realtime";
import { defineMiddleware, defineRoute } from "relkit/routes";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const schema = { $relkit: "schema", jsonSchema: { type: "object" } };
const fn = (id: string) =>
  defineFunction({ id, input: s.object({}), output: s.object({}), handler: () => ({}) });
const authorizeOrder = fn("orders.authorizeOrder");
const recalculate = fn("orders.recalculate");
const exportOrders = {
  kind: "job",
  id: "orders.export-orders",
  ref: { kind: "job", id: "orders.export-orders" },
};
const prices = {
  kind: "cache",
  id: "catalog.prices",
  ref: { kind: "cache", id: "catalog.prices" },
  key: schema,
  value: schema,
};
const orders = {
  kind: "service",
  id: "orders",
  ref: { kind: "service", id: "orders" },
  functions: ["orders.authorizeOrder"],
  jobs: ["orders.exportOrders"],
};

/** Middleware with a stored ID, as discovery gives it. */
function middleware(id: string, dependencies: Record<string, readonly string[]>) {
  const value = defineMiddleware("/orders/*", {
    dependencies,
    handler: async (_c, next) => next(),
  } as never);
  return { ...value, id, ref: { kind: "middleware", id } };
}

/** A raw route with a stored ID, as discovery gives it. */
function rawRoute(id: string, dependencies: Record<string, readonly string[]>) {
  const value = defineRoute({ id, dependencies, handler: async () => new Response("ok") } as never);
  return { ...value, method: "POST", path: "/orders/export" };
}

/** A channel whose guard declares clients, with a stored ID, as discovery gives it. */
function channel(id: string, dependencies: Record<string, readonly string[]>) {
  const value = defineChannel({
    params: s.object({}),
    events: { changed: s.object({}) },
    dependencies,
    client: { authorize: () => true },
  } as never);
  return { ...(value as object), id, ref: { kind: "channel", id } };
}

function compile(...descriptors: object[]) {
  return normalizeCompilation({
    descriptors: [authorizeOrder, recalculate, exportOrders, prices, orders, ...descriptors],
    projectRoot: "/workspace/app",
  });
}

/** The findings about one descriptor's list: names that name nothing, and private names. */
function listFindings(result: ReturnType<typeof compile>) {
  return result.diagnostics
    .filter(
      (d) =>
        d.code === "RELKIT_DEPENDENCY_PRIVATE" ||
        (d.code === "RELKIT_MISSING_TARGET" && d.message.includes("names no")),
    )
    .map((d) => d.code);
}

const edgesFrom = (result: ReturnType<typeof compile>, from: string) =>
  result.graph.edges.filter((edge) => edge.from === from).map(({ kind, to }) => `${kind} ${to}`);

describe("declared clients of middleware and raw routes in the graph", () => {
  test("middleware that declares a function has an edge to it", () => {
    const result = compile(
      middleware("order-auth", { functions: ["orders.authorizeOrder"], cache: ["catalog.prices"] }),
    );
    expect(edgesFrom(result, "order-auth").sort()).toEqual([
      "calls-function orders.authorizeOrder",
      "uses-cache catalog.prices",
    ]);
    expect(listFindings(result)).toEqual([]);
  });

  test("a raw route that declares a job has an edge to it", () => {
    const result = compile(rawRoute("orders.export", { jobs: ["orders.exportOrders"] }));
    expect(edgesFrom(result, "orders.export")).toEqual(["enqueues-job orders.export-orders"]);
    expect(listFindings(result)).toEqual([]);
  });

  test("a raw route is outside every service, whatever its ID begins with", () => {
    const result = compile(rawRoute("orders.export", { functions: ["orders.recalculate"] }));
    expect(listFindings(result)).toEqual(["RELKIT_DEPENDENCY_PRIVATE"]);
  });

  test("middleware may only name functions their service lists, and names that exist", () => {
    const result = compile(
      middleware("order-auth", { functions: ["orders.recalculate"], cache: ["catalog.pricez"] }),
    );
    expect(listFindings(result).sort()).toEqual([
      "RELKIT_DEPENDENCY_PRIVATE",
      "RELKIT_MISSING_TARGET",
    ]);
  });

  test("middleware without dependencies has no dependency edges", () => {
    const value = defineMiddleware("/orders/*", async (_c, next) => next());
    const result = compile({ ...value, id: "plain", ref: { kind: "middleware", id: "plain" } });
    expect(edgesFrom(result, "plain")).toEqual([]);
  });

  test("a channel guard that declares a function and a cache has an edge to each", () => {
    const result = compile(
      channel("orders.updates", {
        functions: ["orders.authorizeOrder"],
        cache: ["catalog.prices"],
      }),
    );
    expect(edgesFrom(result, "orders.updates").sort()).toEqual([
      "calls-function orders.authorizeOrder",
      "uses-cache catalog.prices",
    ]);
    expect(listFindings(result)).toEqual([]);
  });

  test("a channel guard is outside every service, whatever its ID begins with", () => {
    const result = compile(channel("orders.updates", { functions: ["orders.recalculate"] }));
    expect(listFindings(result)).toEqual(["RELKIT_DEPENDENCY_PRIVATE"]);
  });
});
