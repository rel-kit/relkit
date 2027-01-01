/**
 * Requirement inference of an exported service (design D4, D11): one requirement per kind its members
 * use, with the labels their `connection` fields name, the drivers its entities allow, and
 * `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED` for a driver `database.drivers` adds.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import {
  inferExportRequirements,
  type RequirementSource,
} from "../../packages/cli/src/compiler/export-requirements.ts";
import { exportRequirementFindings } from "../../packages/cli/src/compiler/export-requirements-check.ts";
import type { NormalizationWork } from "../../packages/cli/src/compiler/normalize-types.ts";

const descriptor = (kind: string, id: string, value: Record<string, unknown> = {}) => ({
  kind,
  id,
  value,
});
const database = (id: string, entities: readonly object[], extra: object = {}) => ({
  kind: "service",
  id,
  source: { file: `src/services/${id}/service.ts` },
  capability: { kind: "database", opensFrom: "database", entities, ...extra },
});
const entity = (name: string, fields: readonly string[], view?: string) => ({
  entity: name,
  fields: fields.map((kind, index) => ({ name: `f${index}`, kind, unique: false, primary: false })),
  ...(view === undefined ? {} : { view: { kind: view, reads: [] } }),
});

/** The requirements of `moyasar` from the given descriptors and nodes. */
function infer(
  descriptors: RequirementSource["descriptors"],
  nodes: RequirementSource["nodes"] = [],
) {
  return inferExportRequirements({ descriptors, nodes }, "moyasar");
}

describe("one requirement per kind", () => {
  const cases: readonly [string, RequirementSource["descriptors"], string][] = [
    ["a cache", [descriptor("cache", "moyasar.rates")], "cache"],
    ["a bucket", [descriptor("bucket", "moyasar.receipts")], "storage"],
    ["a channel", [descriptor("channel", "moyasar.feed")], "realtime"],
    ["a job", [descriptor("job", "moyasar.settle")], "jobs"],
    ["a task", [descriptor("task", "moyasar.retry")], "jobs"],
    [
      "a durable event function",
      [descriptor("function", "moyasar.onPaid", { event: "x" })],
      "events",
    ],
    ["an email", [descriptor("email", "moyasar.receipt")], "email"],
    ["an agent", [descriptor("agent", "moyasar.support")], "model"],
    [
      "databases",
      [descriptor("function", "moyasar.charge", { dependencies: { databases: ["database"] } })],
      "database",
    ],
  ];
  for (const [name, descriptors, kind] of cases)
    test(name, () => {
      expect(infer(descriptors, [database("database", [])]).requirements).toEqual([
        { kind, labels: ["default"] },
      ] as never);
    });

  test("functions and events alone need nothing", () => {
    expect(
      infer([
        descriptor("function", "moyasar.charge"),
        descriptor("event", "moyasar.paid"),
        descriptor("function", "moyasar.log", { event: "x", delivery: "ephemeral" }),
      ]).requirements,
    ).toEqual([]);
  });

  test("another service's members do not count", () => {
    expect(infer([descriptor("cache", "orders.prices")]).requirements).toEqual([]);
  });

  test("a durable event function on a named connection", () => {
    expect(
      infer([descriptor("function", "moyasar.onPaid", { event: "x", connection: "bus" })])
        .requirements,
    ).toEqual([{ kind: "events", labels: ["bus"] }]);
  });

  test("two labelled caches", () => {
    expect(
      infer([
        descriptor("cache", "moyasar.idempotency", { connection: "idempotency" }),
        descriptor("cache", "moyasar.rates", { connection: "rates" }),
      ]).requirements,
    ).toEqual([{ kind: "cache", labels: ["idempotency", "rates"] }]);
  });
});

describe("drivers", () => {
  const charge = descriptor("function", "moyasar.charge", {
    dependencies: { databases: ["ledger"] },
  });

  test("every driver without a narrowing feature", () => {
    expect(infer([charge], [database("ledger", [entity("Payment", ["string"])])]).drivers).toEqual([
      "sqlite",
      "postgres",
      "mysql",
      "mongo",
    ]);
  });

  test("a vector field and a view leave Postgres", () => {
    const result = infer(
      [charge],
      [database("ledger", [entity("Payment", ["vector"]), entity("Totals", [], "query")])],
    );
    expect(result.drivers).toEqual(["postgres"]);
    expect(result.requirements).toEqual([{ kind: "database", labels: ["default"] }]);
  });

  test("an entity's key leaves MongoDB, or only MongoDB", () => {
    const keyed = (kind: string) => ({
      ...entity("Payment", ["string"]),
      fields: [{ name: "id", kind, unique: true, primary: true }],
    });
    expect(infer([charge], [database("ledger", [keyed("integer")])]).drivers).toEqual([
      "sqlite",
      "postgres",
      "mysql",
    ]);
    expect(infer([charge], [database("ledger", [keyed("objectId")])]).drivers).toEqual(["mongo"]);
  });

  test("a database service that is not listed does not narrow", () => {
    expect(infer([charge], [database("search", [entity("Doc", ["vector"])])]).drivers).toHaveLength(
      4,
    );
  });
});

describe("database.drivers", () => {
  /** The findings for an export.ts that lists the given drivers over a vector entity. */
  function check(drivers: string, folder = "moyasar", name = folder) {
    const root = mkdtempSync(join(tmpdir(), "relkit-export-drivers-"));
    try {
      mkdirSync(join(root, `src/services/${folder}`), { recursive: true });
      writeFileSync(
        join(root, `src/services/${folder}/export.ts`),
        `import { exportService } from "relkit/services";\nimport { moyasar } from "./service.js";\nexport default exportService(moyasar, { database: { drivers: [${drivers}] } });\n`,
      );
      const work = {
        input: { projectRoot: root },
        graph: {
          nodes: [
            { kind: "service", id: folder, source: { file: `src/services/${folder}/service.ts` } },
            database("database", [entity("Payment", ["vector"])], { default: true }),
          ],
        },
        descriptors: [
          descriptor("function", `${name}.charge`, { dependencies: { databases: ["database"] } }),
        ],
      } as unknown as NormalizationWork;
      return exportRequirementFindings(work);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  test("a driver the entities rule out fails and names the feature", () => {
    const found = check('"postgres", "mysql"');
    expect(found.map(({ code, line }) => `${line} ${code}`)).toEqual([
      "3 RELKIT_SERVICE_EXPORT_DRIVER_WIDENED",
    ]);
    expect(found[0]!.message).toContain("mysql");
    expect(found[0]!.message).toContain("a vector field of Payment");
  });

  test("a multi-word service is checked through its camelCase members", () => {
    expect(check('"postgres", "mysql"', "pub-settings", "pubSettings")).toHaveLength(1);
  });

  test("narrowing passes", () => {
    expect(check('"postgres"')).toEqual([]);
  });
});
