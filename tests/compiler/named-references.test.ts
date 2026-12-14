/**
 * References written as names (design D10) resolve in the compiler to the nodes and values the
 * imports gave: a job's task, a tool's target, an agent's tools, a rate limit's store, a request
 * transform and declared errors.
 */
import { langchain } from "@relkit/langchain";
import { describe, expect, test } from "bun:test";
import { defineAgent } from "relkit/agents";
import { defineCache } from "relkit/cache";
import { defineError, defineFunction } from "relkit/functions";
import { defineJob, defineTask } from "relkit/jobs";
import { defineRoute, defineTransform, http } from "relkit/routes";
import { s } from "relkit/schema";
import { defineTool } from "relkit/tools";
import { NORMALIZE_CODES, normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";

const exportOrders = defineTask({
  id: "orders.export-orders",
  version: "1",
  input: s.object({ since: s.string() }),
  output: s.number(),
  handler: () => 0,
});
const getOrder = defineFunction({
  id: "orders.get-order",
  input: s.object({ orderId: s.string() }),
  output: s.object({ total: s.number() }),
  handler: () => ({ total: 1 }),
});
const rateLimits = defineCache({ id: "orders.rate-limits", key: s.string(), value: s.number() });
const prices = defineCache({ id: "orders.prices", key: s.string(), value: s.string() });
const notFound = defineError({
  id: "orders.not-found",
  data: s.object({ orderId: s.string() }),
  message: "Order not found",
});

/** Normalizes descriptors; routes are wrapped as a route file would give them. */
function compile(...descriptors: object[]) {
  return normalizeCompilation({
    descriptors: descriptors.map((descriptor) =>
      (descriptor as { kind?: string }).kind === "route" ? routeFile(descriptor) : descriptor,
    ),
    projectRoot: "/workspace/app",
  });
}

function routeFile(descriptor: object) {
  const file = "src/routes/orders/route.ts";
  const id = (descriptor as { id: string }).id;
  return {
    descriptor,
    exportName: "GET",
    exportKind: "named" as const,
    source: { file, line: 1, column: 1 },
    reference: {
      generationId: "named",
      descriptorId: id,
      kind: "route",
      module: file,
      exportName: "GET",
    },
  };
}

function codes(result: ReturnType<typeof compile>) {
  return result.diagnostics.map((diagnostic) => diagnostic.code);
}

function edgesFrom(result: ReturnType<typeof compile>, from: string) {
  return (result.graph?.edges ?? [])
    .filter((edge) => edge.from === from)
    .map(({ kind, to }) => `${kind} ${to}`)
    .sort();
}

describe("references by name in the compiler", () => {
  test("a job by name binds the same task with the same durable routing", () => {
    const imported = compile(
      exportOrders,
      defineJob({ name: "exportOrders", id: "orders.export-orders", task: exportOrders }),
    );
    const named = compile(
      exportOrders,
      defineJob({ name: "exportOrders", id: "orders.export-orders", task: "orders.exportOrders" }),
    );
    expect(codes(named)).toEqual(codes(imported));
    expect(edgesFrom(named, "orders.export-orders")).toEqual(
      edgesFrom(imported, "orders.export-orders"),
    );
    const jobs = (result: ReturnType<typeof compile>) =>
      result.descriptors
        .filter(({ kind }) => kind === "job")
        .map(({ id, value }) => [id, (value as { task: { id: string } }).task.id]);
    // One job, the declared one: the named task gets no implicit job beside it.
    expect(jobs(named)).toEqual([["orders.export-orders", "orders.export-orders"]]);
    expect(jobs(named)).toEqual(jobs(imported));
  });

  test("a job naming no task is reported with the name", () => {
    const result = compile(
      exportOrders,
      defineJob({ name: "exportOrders", task: "orders.exportOrderz" }),
    );
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        code: NORMALIZE_CODES.missingTarget,
        message: expect.stringContaining("orders.exportOrderz"),
      }),
    );
  });

  test("a tool by target name exposes its function with the function's schemas", () => {
    const options = {
      id: "orders.lookup-order",
      description: "Read an order",
      sideEffect: "read",
      approval: "never",
    } as const;
    const imported = compile(getOrder, defineTool({ ...options, target: getOrder }));
    const named = compile(getOrder, defineTool({ ...options, target: "orders.getOrder" }));
    expect(codes(named)).toEqual(codes(imported));
    expect(edgesFrom(named, "orders.get-order")).toEqual(edgesFrom(imported, "orders.get-order"));
    const target = (result: ReturnType<typeof compile>) =>
      (result.descriptors.find(({ kind }) => kind === "tool")?.value as { target: object }).target;
    expect(target(named)).toEqual(target(imported));
  });

  test("an agent by tool names has the same tools", () => {
    const tool = defineTool({
      id: "orders.lookup-order",
      target: getOrder,
      description: "Read an order",
      sideEffect: "read",
      approval: "never",
    });
    const agent = (tools: readonly (string | typeof tool)[]) =>
      defineAgent({
        id: "orders.assistant",
        runtime: langchain(),
        input: s.string(),
        output: s.string(),
        instructions: "Answer.",
        tools: tools as never,
        limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
      });
    const imported = compile(getOrder, tool, agent([tool]));
    const named = compile(getOrder, tool, agent(["orders.lookupOrder"]));
    const node = (result: ReturnType<typeof compile>) =>
      result.graph?.nodes.find(({ id }) => id === "orders.assistant") as unknown as {
        toolIds: string[];
        clientContract: object;
      };
    expect(node(named).toolIds).toEqual(["orders.lookup-order"]);
    expect(node(named).toolIds).toEqual(node(imported).toolIds);
    expect(node(named).clientContract).toEqual(node(imported).clientContract);
    expect(edgesFrom(named, "orders.assistant")).toEqual(edgesFrom(imported, "orders.assistant"));
    expect(codes(named)).toEqual(codes(imported));
  });

  test("a named rate-limit store counts in that cache", () => {
    const route = (store: unknown) =>
      defineRoute({
        id: "orders.list.http",
        target: getOrder,
        rateLimit: {
          limit: 1,
          windowMs: 1_000,
          key: http.header("x-api-key"),
          store: store as never,
        },
      });
    const storeId = (result: ReturnType<typeof compile>) =>
      (
        result.graph?.nodes.find(({ id }) => id === "orders.list.http") as {
          config: { rateLimit: { storeId?: string } };
        }
      ).config.rateLimit.storeId;
    const named = compile(getOrder, rateLimits, route("orders.rateLimits"));
    expect(storeId(named)).toBe("orders.rate-limits");
    expect(storeId(named)).toBe(storeId(compile(getOrder, rateLimits, route(rateLimits))));
    expect(codes(named)).not.toContain(NORMALIZE_CODES.rateLimitReference);
    // A cache whose value is not a number cannot hold counters.
    expect(codes(compile(getOrder, prices, route("orders.prices")))).toContain(
      NORMALIZE_CODES.rateLimitReference,
    );
  });

  test("a request transform by name resolves to its stored ID", () => {
    const upper = defineTransform({ id: "text.to-upper", schema: s.string() });
    const route = defineRoute({
      id: "orders.find.http",
      target: getOrder,
      request: http.input({
        orderId: http.transform("text.toUpper" as never, http.query("orderId")),
      }),
    });
    const result = compile(getOrder, upper, route);
    expect(codes(result)).not.toContain(NORMALIZE_CODES.missingTransform);
    expect(
      JSON.stringify(result.descriptors.find(({ kind }) => kind === "route")?.value),
    ).toContain('"transformId":"text.to-upper"');
  });

  test("declared errors by name are the errors the imports declare", () => {
    const fn = (errors: readonly unknown[]) =>
      defineFunction({
        id: "orders.cancel-order",
        input: s.object({ orderId: s.string() }),
        output: s.object({}),
        errors: errors as never,
        handler: () => ({}),
      });
    // An error file gives the compiler the error's own fields.
    const error = { ...notFound };
    const imported = compile(error, fn([notFound]));
    const named = compile(error, fn(["orders.notFound"]));
    // A test passes the imported error as a class, which the compiler reads as data only from a
    // snapshot; the named form resolves to the error file's descriptor.
    expect(edgesFrom(named, "orders.cancel-order")).toEqual(["declares-error orders.not-found"]);
    expect(codes(named)).toEqual(codes(imported));
    const unknown = compile(error, fn(["orders.notFounds"]));
    expect(unknown.diagnostics).toContainEqual(
      expect.objectContaining({
        code: NORMALIZE_CODES.missingTarget,
        message: expect.stringContaining("orders.notFounds"),
      }),
    );
  });
});
