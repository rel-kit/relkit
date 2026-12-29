/**
 * `relkit service info <package>[@<version>]` (design D29): it prints each export's props, hooks,
 * requirements, variables, entities, members, events and suggested mounts, from the registry
 * without installing anything, or from the installed package; given an import's folder it also
 * prints the entry each requirement is bound to.
 */
import { expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  application,
  cli,
  files,
  GRAPH,
  project,
  useRegistry,
} from "./service-registry-fixture.ts";

useRegistry();

test("before importing, it prints the contract of a version from the registry and installs nothing", async () => {
  const root = await project({ "package.json": { name: "shop", private: true } });
  const before = await files(root);
  const result = await cli(root, "service", "info", "@acme/moyasar@2.0.0");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("@acme/moyasar 2.0.0, from the registry");
  expect(result.output).toContain("    function createPayment, public");
  expect(result.output).not.toContain("refund, public");
  expect(existsSync(join(root, "node_modules"))).toBe(false);
  expect(await files(root)).toEqual(before);
});

test("for an import, it prints the installed contract and the entry each requirement is bound to", async () => {
  const result = await cli(await application(), "service", "info", "payments");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toMatchSnapshot();
  expect(result.output).toContain("Bound to\n  cache default → requests");
});

test("an import's bindings come from the graph's imported field when it has one", async () => {
  const service = {
    id: "payments",
    kind: "service",
    imported: { bindings: [{ kind: "cache", label: "default", entry: "sessions" }] },
  };
  const graph = { ...GRAPH, nodes: [service, ...GRAPH.nodes.slice(1)] };
  const root = await application({ ".relkit/generated/application.graph.json": graph });
  const result = await cli(root, "service", "info", "payments");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("Bound to\n  cache default → sessions");
});

test("without a graph, an import's bindings say to run the check", async () => {
  const root = await application();
  await rm(join(root, ".relkit/generated/application.graph.json"));
  const result = await cli(root, "service", "info", "payments");
  expect(result.output).toContain("Bound to\n  nothing yet: run relkit check");
});

test("an installed package is read from node_modules", async () => {
  const result = await cli(await application(), "service", "info", "@acme/moyasar");
  expect(result.code, result.output).toBe(0);
  expect(result.output).toContain("@acme/moyasar 1.5.0, installed");
  expect(result.output).not.toContain("Bound to");
});

test("--json prints the contracts and the bindings", async () => {
  const result = await cli(await application(), "--json", "service", "info", "payments");
  expect(result.code, result.output).toBe(0);
  const value = JSON.parse(result.output) as Record<string, unknown>;
  expect(value).toMatchObject({
    ok: true,
    import: "payments",
    package: "@acme/moyasar",
    version: "1.5.0",
    source: "installed",
    bindings: [{ kind: "cache", label: "default", entry: "requests" }],
  });
  expect(Object.keys(value["contracts"] as object)).toEqual(["moyasar"]);
});

test("a package that is not installed fails with RELKIT_SERVICE_UNKNOWN", async () => {
  const result = await cli(await application(), "service", "info", "@acme/other");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_UNKNOWN: @acme/other is not installed");
});

test("a package the registry does not have fails with the registry's answer", async () => {
  const result = await cli(await application(), "service", "info", "@acme/other@1.0.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_REGISTRY_NOT_FOUND");
  expect(result.output).toContain('answered 404 Not Found for @acme/other: {"error":"Not found"}');
});

test("a registry error status fails with RELKIT_SERVICE_REGISTRY_UNREACHABLE", async () => {
  const result = await cli(await application(), "service", "info", "@acme/broken@1.0.0");
  expect(result.code).toBe(1);
  expect(result.output).toContain("RELKIT_SERVICE_REGISTRY_UNREACHABLE");
  expect(result.output).toContain("answered 500");
  expect(result.output).toContain("upstream down");
});

test("a missing package is a usage failure", async () => {
  const result = await cli(await application(), "service", "info", "");
  expect(result.code).toBe(2);
  expect(result.output).toContain("RELKIT_SERVICE_USAGE");
});
