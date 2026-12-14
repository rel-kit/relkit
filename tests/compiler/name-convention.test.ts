/** `RELKIT_CONVENTION_NAME` (design D21): a word that ends with its kind. */
import { describe, expect, test } from "bun:test";
import { normalizeCompilation, resolvedIdentities } from "../../packages/cli/src/compiler/index.ts";
import { nameConventionDiagnostics } from "../../packages/cli/src/compiler/name-checks.ts";
import { file, service } from "./name-form-harness.ts";

const root = "src/services/orders";

/** Normalizes the descriptors and returns the name convention warnings. */
function warnings(extracted: Parameters<typeof normalizeCompilation>[0]["extracted"]) {
  const normalization = normalizeCompilation({ extracted, projectRoot: "/workspace/app" });
  return nameConventionDiagnostics(extracted!, resolvedIdentities(normalization.descriptors));
}

describe("RELKIT_CONVENTION_NAME", () => {
  test("order-created-event.event.ts warns and suggests orders.orderCreated", () => {
    const event = file("event", `${root}/events/order-created-event.event.ts`, "orderCreatedEvent");
    const found = warnings([service(false, []), event]);
    expect(found.map(({ code, file: path }) => [code, path])).toEqual([
      ["RELKIT_CONVENTION_NAME", `${root}/events/order-created-event.event.ts`],
    ]);
    expect(found[0]!.message).toContain("orders.orderCreated.");
    expect(found[0]!.suggestion).toContain("orders.orderCreated:");
  });

  test("prices.cache.ts does not", () => {
    const cache = file("cache", `${root}/cache/prices.cache.ts`, "prices");
    expect(warnings([service(false, []), cache])).toEqual([]);
  });

  test("a database service named database does not", () => {
    const database = {
      exportName: "database",
      exportKind: "named",
      reference: { module: "src/services/database/service.ts" },
      source: { file: "src/services/database/service.ts", line: 1, column: 1 },
      descriptor: {
        kind: "service",
        id: "database",
        metadata: {
          kind: "service",
          id: "database",
          ref: { kind: "service", id: "database" },
          capability: { kind: "database", entities: [] },
        },
      },
    };
    expect(nameConventionDiagnostics([database] as never, new Map())).toEqual([]);
  });

  test("a job whose name is not its word warns; a matching one does not", () => {
    const job = (name: string) => {
      const entry = file("job", `${root}/jobs/nightly.job.ts`, "nightly", "orders.nightly");
      return { ...entry, descriptor: { ...entry.descriptor, metadata: { name } } } as never;
    };
    const found = warnings([service(false, []), job("exportOrders")]);
    expect(found.map(({ message }) => message)).toEqual([
      'The job orders.nightly has the name "exportOrders", not its word nightly.',
    ]);
    expect(warnings([service(false, []), job("nightly")])).toEqual([]);
  });

  test("a job without name does not warn; one without id warns, only, when its name is not its file's word", () => {
    const entry = file("job", `${root}/jobs/nightly-export.job.ts`, "nightlyExport", "unbound.3");
    const nameless = {
      ...entry,
      descriptor: { ...entry.descriptor, metadata: { name: "unbound.3" } },
    };
    expect(warnings([service(false, []), nameless as never])).toEqual([]);
    const factory = {
      factory: "defineJob",
      kind: "job",
      idOptional: false,
      id: "omitted",
      position: 0,
    };
    const named = (name: string) =>
      ({
        ...entry,
        exportFact: { factory: { ...factory, options: ["name", "task"] } },
        descriptor: { ...entry.descriptor, id: name, metadata: { name } },
      }) as never;
    const found = warnings([service(false, []), named("nightly")]);
    expect(found.map(({ severity, message }) => [severity, message])).toEqual([
      ["warning", 'The job nightly has the name "nightly", not its word nightlyExport.'],
    ]);
    expect(warnings([service(false, []), named("nightlyExport")])).toEqual([]);
  });
});
