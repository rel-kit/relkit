/** Checks that an application may define several database services with one default. */
import { expect, it } from "vitest";
import { generateContextRegistry } from "../../src/compiler/context-registry.js";
import { normalizeCompilation } from "../../src/compiler/normalize.js";

const database = (id: string, isDefault?: true) => ({
  kind: "service",
  id,
  ref: { kind: "service", id },
  capability: {
    kind: "database",
    entities: [],
    ...(isDefault === undefined ? {} : { default: isDefault }),
  },
});

function diagnostics(descriptors: readonly unknown[]): readonly string[] {
  return normalizeCompilation({ descriptors, appId: "app", sources: [] }).diagnostics.map(
    (entry) => entry.message,
  );
}

it("accepts several database services when exactly one is the default", () => {
  expect(diagnostics([database("main", true), database("analytics")])).toEqual([]);
  expect(diagnostics([database("main")])).toEqual([]);
});

it("rejects several database services without exactly one default", () => {
  const message =
    "Several database services need exactly one with default: true; it becomes ctx.database and the Better Auth database.";
  expect(diagnostics([database("main"), database("analytics")])).toEqual([message]);
  expect(diagnostics([database("main", true), database("analytics", true)])).toEqual([message]);
});

it("types ctx.database as the default service", () => {
  const extracted = (exportName: string, isDefault?: true) => ({
    exportName,
    reference: { module: `src/services/${exportName}/service.ts` },
    descriptor: { kind: "service", id: exportName, metadata: database(exportName, isDefault) },
  });
  const registry = generateContextRegistry(
    [extracted("analytics"), extracted("main", true)] as never,
    { projectRoot: "/app" },
  );
  expect(registry).toContain(
    'readonly database: import("relkit/database").Database<typeof import("../../src/services/main/service.js")["main"]>;',
  );
});
