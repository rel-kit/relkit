/**
 * `RELKIT_DEPRECATED_ROUTE_EXPORTS` and `RELKIT_DEPRECATED_REFERENCE_IMPORTS` (design D8, D10, D17):
 * `relkit check` reads `defineRoute`, `defineServiceRoutes` and references written as imports from
 * syntax and reports each place once at the level of `check.deprecated`. The forms keep compiling.
 */
import { langchain } from "@relkit/langchain";
import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { defineAgent } from "relkit/agents";
import { defineCache } from "relkit/cache";
import { defineFunction } from "relkit/functions";
import { defineJob, defineTask } from "relkit/jobs";
import { defineRoute, defineTransform, http } from "relkit/routes";
import { s } from "relkit/schema";
import { defineTool } from "relkit/tools";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { routeExportFindings } from "../../packages/cli/src/compiler/check-probes/route-export-deprecation.ts";
import { referenceImportFindings } from "../../packages/cli/src/compiler/check-probes/reference-import-deprecation.ts";
import { applyCheckLevels } from "../../packages/cli/src/compiler/check-levels.ts";
import { defaultCheckLevels } from "../../packages/cli/src/compiler/config-loader-optional.ts";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { compileProject } from "./fixture-runner.ts";

const root = "/workspace/app";

/** The findings of both rules in one file, as code and line. */
function findings(text: string, file = `${root}/src/routes/orders/route.ts`) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const authored = { source, imports: new Map<string, string>() };
  const sources = { files: new Map([[file, authored]]), eventFunctions: false };
  return [
    ...routeExportFindings(authored, sources, root),
    ...referenceImportFindings(authored, sources, root),
  ];
}

const at = (found: ReturnType<typeof findings>) => found.map(({ code, line }) => `${line} ${code}`);

describe("RELKIT_DEPRECATED_ROUTE_EXPORTS", () => {
  test("each defineRoute and defineServiceRoutes call warns once, pointing to defineRoutes", () => {
    const found = findings(`import { defineRoute, defineServiceRoutes as map } from "relkit/routes";
import * as routing from "relkit/routes";
import { orders } from "../../services/orders/service.js";
export const GET = defineRoute({ target: orders.getOrder });
export const { POST } = map(orders, { POST: "createOrder" });
export const PUT = routing.defineRoute({ handler: () => new Response("ok") });`);
    expect(at(found)).toEqual([
      "4 RELKIT_DEPRECATED_ROUTE_EXPORTS",
      "5 RELKIT_DEPRECATED_ROUTE_EXPORTS",
      "6 RELKIT_DEPRECATED_ROUTE_EXPORTS",
    ]);
    for (const finding of found) {
      expect(finding.severity).toBe("warning");
      expect(finding.message).toContain("defineRoutes");
      expect(finding.suggestion).toContain("guides/upgrade/relkit-1-3#route-map");
    }
  });

  test("a defineRoutes map is not reported", () => {
    expect(
      findings(`import { defineRoutes } from "relkit/routes";
export const routes = defineRoutes({ GET: "orders.getOrder", POST: { handler: () => new Response("ok") } });`),
    ).toEqual([]);
  });

  test('check.deprecated "error" makes it an error, and "off" drops it', () => {
    const found = findings(`import { defineRoute } from "relkit/routes";
export const GET = defineRoute({ handler: () => new Response("ok") });`);
    const levels = (deprecated: "error" | "off") => ({
      levels: { ...defaultCheckLevels(undefined), deprecated },
    });
    expect(applyCheckLevels(found, levels("error") as never).map((d) => d.severity)).toEqual([
      "error",
    ]);
    expect(applyCheckLevels(found, levels("off") as never)).toEqual([]);
  });
});

describe("RELKIT_DEPRECATED_REFERENCE_IMPORTS", () => {
  const imports = `import { defineAgent, defineJob, defineTool } from "relkit";
import { defineRoutes, http } from "relkit/routes";
import { exportOrders, getOrder, lookupOrder, rateLimits, toUpper } from "./imports.js";
`;

  test("each imported task, target, tool list, store and transform, and asTool, warns once", () => {
    const found = findings(
      `${imports}export const job = defineJob({ task: exportOrders });
export const tool = defineTool({ target: getOrder, description: "Read" });
export const view = getOrder.asTool();
export const agent = defineAgent({ tools: ["orders.cancelOrder", lookupOrder, view] });
export const routes = defineRoutes({
  GET: { target: "orders.getOrder", rateLimit: { limit: 1, windowMs: 1, store: rateLimits },
    request: http.input({ id: http.transform(toUpper, http.query("id")) }) },
});`,
      `${root}/src/services/orders/references.ts`,
    );
    expect(at(found)).toEqual(
      [4, 5, 6, 7, 9, 10].map((line) => `${line} RELKIT_DEPRECATED_REFERENCE_IMPORTS`),
    );
    for (const finding of found)
      expect(finding.suggestion).toContain("guides/upgrade/relkit-1-3#references-by-name");
  });

  test("names, local constants of names and a rate limit outside a route are not reported", () => {
    expect(
      findings(
        `${imports}const tools = ["orders.lookupOrder"] as const;
export const job = defineJob({ task: "orders.exportOrders" });
export const tool = defineTool({ target: "orders.getOrder", description: "Read" });
export const agent = defineAgent({ tools });
export const other = { rateLimit: { store: rateLimits } };
export const upper = s.string().transform(toUpper);
export const routes = defineRoutes({
  GET: { target: "orders.getOrder", rateLimit: { limit: 1, windowMs: 1, store: "orders.rateLimits" },
    request: http.input({ id: http.transform("text.toUpper", http.query("id")) }) },
});`,
        `${root}/src/services/orders/references.ts`,
      ),
    ).toEqual([]);
  });
});

describe("the deprecated forms keep compiling", () => {
  test("defineServiceRoutes and defineRoute exports compile without errors", async () => {
    const result = await compileProject(
      "service-route-map",
      resolve(import.meta.dir, "fixtures/service-route-map"),
    );
    expect(result.diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
  });

  test("an imported task, target, tool list, store and transform, and asTool, compile without errors", () => {
    const task = defineTask({
      id: "orders.export-orders",
      version: "1",
      input: s.object({}),
      output: s.number(),
      handler: () => 0,
    });
    const getOrder = defineFunction({
      id: "orders.get-order",
      input: s.object({ id: s.string() }),
      output: s.object({}),
      handler: () => ({}),
    });
    const tool = { description: "Read an order", sideEffect: "read", approval: "never" } as const;
    const target = defineTool({ ...tool, id: "orders.lookup-order", target: getOrder });
    const view = getOrder.asTool({ ...tool, id: "orders.get-order.tool" });
    const store = defineCache({ id: "orders.rate-limits", key: s.string(), value: s.number() });
    const upper = defineTransform({ id: "text.to-upper", schema: s.string() });
    const route = defineRoute({
      id: "orders.get.http",
      target: getOrder,
      rateLimit: { limit: 1, windowMs: 1_000, key: http.header("x-api-key"), store },
      request: http.input({ id: http.transform(upper, http.query("id")) }),
    });
    const agent = defineAgent({
      id: "orders.assistant",
      runtime: langchain(),
      input: s.string(),
      output: s.string(),
      instructions: "Answer.",
      tools: [target, view],
      limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
    });
    const file = "src/routes/orders/route.ts";
    const routeFile = {
      descriptor: route,
      exportName: "GET",
      exportKind: "named" as const,
      source: { file, line: 1, column: 1 },
      reference: {
        generationId: "named",
        descriptorId: route.id,
        kind: "route",
        module: file,
        exportName: "GET",
      },
    };
    const job = defineJob({ name: "exportOrders", id: "orders.export-orders", task });
    const result = normalizeCompilation({
      descriptors: [task, getOrder, target, view, store, upper, routeFile, agent, job],
      projectRoot: root,
    });
    // The agent's runtime package metadata is the application's, which a bare compilation has not.
    const errors = result.diagnostics.filter(
      ({ code, severity }) =>
        severity === "error" && code !== "RELKIT_RUNTIME_INTEGRATION_PACKAGE_MISSING",
    );
    expect(errors).toEqual([]);
    const edges = (result.graph?.edges ?? []).map(({ kind, from, to }) => `${kind} ${from} ${to}`);
    expect(edges).toEqual(
      expect.arrayContaining([
        "targets-task job.orders.export-orders task.orders.export-orders",
        "targets-function orders.lookup-order orders.get-order",
        "targets-function orders.get-order.tool orders.get-order",
        "uses-tool orders.assistant orders.lookup-order",
        "uses-tool orders.assistant orders.get-order.tool",
        "uses-cache orders.get.http orders.rate-limits",
      ]),
    );
    const compiled = result.descriptors.find(({ kind }) => kind === "route")?.value;
    expect(JSON.stringify(compiled)).toContain('"transformId":"text.to-upper"');
  });
});
