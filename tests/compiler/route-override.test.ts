/**
 * `http.override` in the compiler: inference maps every input field as for a route without
 * `request`, the override's fields replace the inferred ones by key, and a path parameter the
 * override reads into another field is not reported as missing from the input.
 */
import { describe, expect, test } from "bun:test";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineFunction } from "relkit/functions";
import { defineRoute, http, type HttpRouteRequest } from "relkit/routes";
import { s } from "relkit/schema";

const target = defineFunction({
  id: "orders.place",
  input: s.object({ orderId: s.string(), key: s.string(), note: s.string().optional() }),
  output: s.object({ ok: s.boolean() }),
  handler: async () => ({ ok: true }),
});

describe("route request override", () => {
  test("a write route keeps the inferred fields the override does not list", () => {
    const result = compile("POST", "src/routes/orders/[orderId]/route.ts", {
      key: http.header("idempotency-key"),
    });
    expect(routeValue(result).request).toEqual({
      kind: "input",
      fields: {
        orderId: { kind: "path", name: "orderId" },
        key: { kind: "header", name: "idempotency-key" },
        note: { kind: "optional", value: { kind: "body", name: "note" } },
      },
    });
    expect(errors(result)).toEqual([]);
  });

  test("a read route infers the query and lets the override read a renamed path parameter", () => {
    const result = compile("GET", "src/routes/orders/[id]/route.ts", {
      orderId: http.path("id"),
    });
    expect(routeValue(result).request).toEqual({
      kind: "input",
      fields: {
        orderId: { kind: "path", name: "id" },
        key: { kind: "query", name: "key" },
        note: { kind: "optional", value: { kind: "query", name: "note" } },
      },
    });
    expect(errors(result)).toEqual([]);
  });

  test("a path parameter that is neither an input field nor read by the override still fails", () => {
    const result = compile("GET", "src/routes/orders/[id]/route.ts", {
      key: http.header("x-key"),
    });
    expect(errors(result)).toContainEqual(
      expect.objectContaining({
        code: "RELKIT_MAPPING_INCOMPATIBLE",
        message: expect.stringContaining('"id"'),
      }),
    );
  });
});

function compile(method: string, file: string, fields: Parameters<typeof http.override>[0]) {
  const request: HttpRouteRequest = http.override(fields);
  const descriptor = defineRoute({ id: "orders.place.route", target, request });
  return normalizeCompilation({
    descriptors: [
      target,
      {
        descriptor,
        exportName: method,
        exportKind: "named",
        source: { file, line: 1, column: 14 },
        reference: {
          generationId: "route-override-test",
          descriptorId: descriptor.id,
          kind: "route",
          module: file,
          exportName: method,
        },
      },
    ],
  });
}

function errors(result: ReturnType<typeof normalizeCompilation>) {
  return result.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
}

function routeValue(result: ReturnType<typeof normalizeCompilation>): Record<string, any> {
  return result.descriptors.find(({ kind }) => kind === "route")?.value as Record<string, any>;
}
