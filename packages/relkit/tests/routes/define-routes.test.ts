/**
 * `defineRoutes(map)` (design D8) at run time: a function's name or `{ target }` becomes a function
 * route that keeps the name and reads its target once the manifest binds the function; a handler
 * entry is the raw route `defineRoute` gives; `ALL` takes a handler only; invalid entries fail with
 * RouteOperationError.
 */
import { Effect } from "effect";
import { describe, expect, test } from "vitest";
import { defineFunction } from "../../src/functions/index.js";
import { recordDescriptorName } from "../../src/invocation/descriptor-names.js";
import { defineRoute, defineRoutes, defineRoutesEffect } from "../../src/routes/index.js";
import { RouteOperationError } from "../../src/routes/route-observability.js";
import { s } from "../../src/schema/index.js";

const getOrder = defineFunction({
  id: "routemap.get-order",
  input: s.object({ orderId: s.string() }),
  output: s.object({ orderId: s.string() }),
  handler: async ({ orderId }) => ({ orderId }),
});

const reason = (map: object) =>
  Effect.runSync(Effect.flip(defineRoutesEffect(map as never))) as RouteOperationError;

describe("defineRoutes", () => {
  test("a named target is kept by name and read once the function is bound", () => {
    const routes = defineRoutes({
      GET: "routemap.getOrder",
      DELETE: { target: "routemap.getOrder", successStatus: 202, stream: undefined },
    });
    const { GET, DELETE } = routes as unknown as Record<string, Record<string, unknown>>;
    expect(GET!.targetName).toBe("routemap.getOrder");
    expect(GET!.target).toBeUndefined();
    expect(DELETE!.successStatus).toBe(202);
    expect(String(GET!.id)).toMatch(/^unbound\./);
    expect(Object.isFrozen(routes)).toBe(true);
    expect(Object.isFrozen(GET)).toBe(true);
    recordDescriptorName(getOrder, "routemap.get-order");
    expect(GET!.target).toBe(getOrder);
    expect(DELETE!.target).toBe(getOrder);
  });

  test("a named target keeps an id it declares", () => {
    const { GET } = defineRoutes({ GET: { id: "route.get.orders", target: "routemap.getOrder" } });
    expect(GET.id).toBe("route.get.orders");
  });

  test("a handler entry is the raw route defineRoute gives, with or without an id", () => {
    const handler = () => new Response("ok");
    const { POST, ALL } = defineRoutes({
      POST: { handler },
      ALL: { id: "route.all.auth", handler },
    });
    const single = defineRoute({ handler });
    const unbound = { id: "", ref: { kind: "route", id: "" } };
    expect({ ...POST, ...unbound }).toEqual({ ...single, ...unbound });
    expect(POST.raw).toBe(true);
    expect(ALL.id).toBe("route.all.auth");
  });

  test("a stream format on a named target is checked for its shape only", () => {
    const { GET } = defineRoutes({
      GET: { target: "routemap.getOrder", stream: { format: "sse" } },
    }) as unknown as Record<string, Record<string, unknown>>;
    expect(GET!.stream).toEqual({ format: "sse" });
    expect(reason({ GET: { target: "routemap.getOrder", stream: { format: "xml" } } }).reason).toBe(
      "Route stream format must be sse, text, or bytes",
    );
  });

  test("invalid maps and entries fail with RouteOperationError", () => {
    const handler = () => new Response("ok");
    const cases: readonly (readonly [unknown, string])[] = [
      [null, "Routes must be an object"],
      [{ FETCH: "routemap.getOrder" }, 'Invalid route method "FETCH"'],
      [{ GET: 1 }, "Route GET needs a name or options"],
      [
        { GET: { target: "routemap.getOrder", handler } },
        "Route GET has a target or a handler, not both",
      ],
      [{ ALL: "routemap.getOrder" }, "ALL takes a handler only"],
      [
        { GET: { target: getOrder } },
        'Route GET names its target, such as target: "orders.getOrder"',
      ],
      [
        { GET: "getOrder" },
        'Route target "getOrder" is not a function\'s name such as "orders.getOrder"',
      ],
      [
        { GET: { target: "routemap.getOrder", timeoutMs: -1 } },
        "timeoutMs must be a positive integer",
      ],
      [{ GET: { handler: 1 } }, "Raw routes require only a handler"],
    ];
    for (const [map, message] of cases) {
      const error = reason(map as object);
      expect(error).toBeInstanceOf(RouteOperationError);
      expect(error.reason).toBe(message);
    }
    expect(() => defineRoutes({ GET: "getOrder" } as never)).toThrow(TypeError);
  });
});
