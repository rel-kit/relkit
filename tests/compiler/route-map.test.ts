/**
 * A `defineRoutes` map exported as `routes` (design D8) compiles to the same route contracts as the
 * same routes exported one by one: a function's name, `{ target, …options }` and `{ handler }`. A raw
 * route's ID is derived from its method and path unless the entry sets one. A map beside a named
 * method, a map that is not exported as `routes` and a target no function has are reported.
 */
import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { compileProject } from "./fixture-runner.ts";

type Node = Readonly<Record<string, unknown>>;

const fixture = (name: string) => compileProject(name, resolve(import.meta.dir, "fixtures", name));

/** The route triggers of one route directory, without what the path decides. */
function routesIn(nodes: readonly Node[], directory: string) {
  return nodes
    .filter((node) => node.kind === "trigger" && String(node.id).includes(`.${directory}.`))
    .map((node) => {
      const config = { ...(node.config as Record<string, unknown>) };
      delete config.path;
      delete config.runtimePaths;
      const { id, source: _source, config: _config, ...rest } = node;
      // A raw route is its own target.
      const target = rest.targetFunctionId === id ? "itself" : rest.targetFunctionId;
      return { ...rest, targetFunctionId: target, config };
    })
    .sort((left, right) =>
      String((left.config as Node).method).localeCompare(String((right.config as Node).method)),
    );
}

describe("defineRoutes in the compiler", () => {
  test("a map compiles to the same route contracts as the routes declared one by one", async () => {
    const result = await fixture("route-map");
    expect(result.diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    const graph = JSON.parse(result.graphBytes) as {
      readonly nodes: readonly Node[];
      readonly edges: readonly Node[];
    };
    const map = routesIn(graph.nodes, "map");
    expect(map.map((node) => (node.config as Node).method)).toEqual(["DELETE", "GET", "POST"]);
    expect(map).toEqual(routesIn(graph.nodes, "single"));
    const targets = (directory: string) =>
      graph.edges
        .filter((edge) => String(edge.from).includes(`.${directory}.`))
        .map(({ kind, to }) => `${String(kind)} ${String(to)}`)
        .sort();
    expect(targets("map")).toEqual(targets("single"));
    expect(targets("map")).toEqual([
      "targets-function orders.delete-order",
      "targets-function orders.get-order",
    ]);
    expect(result.manifest).toContain('["routes"]["GET"]');
    expect(result.manifest).toContain('["routes"]["DELETE"]');
  });

  test("a raw route's ID comes from its method and path unless the entry sets one", async () => {
    const result = await fixture("route-map");
    const ids = JSON.parse(result.graphBytes)
      .nodes.filter((node: Node) => node.kind === "trigger")
      .map((node: Node) => node.id);
    expect(ids).toContain("route.post.map.by-order-id");
    expect(ids).toContain("route.get.health");
    expect(ids).toContain("health.probe");
  });

  test("an entry held in a variable takes its ID from its method and path", async () => {
    const result = await fixture("route-map");
    expect(result.diagnostics.filter(({ file }) => file === "src/routes/held/route.ts")).toEqual(
      [],
    );
    const graph = JSON.parse(result.graphBytes) as {
      readonly nodes: readonly Node[];
      readonly edges: readonly Node[];
    };
    const ids = graph.nodes.filter((node) => node.kind === "trigger").map((node) => node.id);
    expect(ids).toContain("route.get.held");
    expect(ids.filter((id) => String(id).startsWith("unbound."))).toEqual([]);
    expect(graph.edges).toContainEqual(
      expect.objectContaining({ from: "route.get.held", to: "orders.get-order" }),
    );
  });

  test("a streaming route that names a streamOf function is not reported", async () => {
    const result = await fixture("route-map");
    const reports = result.diagnostics.filter(({ file }) => file === "src/routes/reports/route.ts");
    expect(reports).toEqual([]);
  });

  test("a map beside a named method, an unexported map and a missing target are reported", async () => {
    const result = await fixture("route-map-errors");
    const found = result.diagnostics.map(({ code, file, message }) => ({ code, file, message }));
    expect(found).toContainEqual(
      expect.objectContaining({
        code: "RELKIT_ROUTE_EXPORT_METHOD",
        file: "src/routes/mixed/route.ts",
        message: expect.stringContaining("exports `routes` and also POST"),
      }),
    );
    expect(found).toContainEqual(
      expect.objectContaining({
        code: "RELKIT_ROUTE_EXPORT_METHOD",
        file: "src/routes/unexported/route.ts",
        message: expect.stringContaining("export const routes = defineRoutes"),
      }),
    );
    expect(found).toContainEqual(
      expect.objectContaining({
        code: "RELKIT_MISSING_TARGET",
        file: "src/routes/missing/route.ts",
        message: expect.stringContaining('"orders.missing"'),
      }),
    );
  });
});
