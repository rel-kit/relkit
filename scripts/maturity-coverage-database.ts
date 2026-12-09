/**
 * Coverage rows of the four database capabilities (filters, read replicas, views, hooks and the audit
 * trail), with a test for each database a row is offered on, as the D4 table of
 * `stabilize-database-and-release-1-0` holds them. They are Labs until that change moves them to
 * Core, so `scripts/maturity-coverage-table.ts` exports them apart from the Core table; the check
 * holds them to the same rules already.
 */
import type { DatabaseTests, FeatureCoverage } from "./maturity-coverage.types.js";

const SQLITE = "packages/relkit/tests/database/conformance/labs-conformance.ts";
const SQLITE_VIEWS = "packages/relkit/tests/database/conformance/views-conformance.ts";
const POSTGRES = "integrations/packages/postgres/tests/conformance/labs-conformance.ts";
const conformance = (database: string, name: string): string =>
  `integrations/packages/${database}/tests/conformance/${name}-conformance.ts`;
const MYSQL = conformance("mysql", "capabilities");
const MONGODB = conformance("mongodb", "capabilities");
/** The replica test through the generated server: a `bun:test` suite, on the Bun leg only. */
const SERVED_REPLICAS = "tests/integration/database-replicas.test.ts";

const DATABASE = "packages/relkit/src/database/";
/** The scripts of the capabilities; a change to one selects every row they test. */
const SCRIPTS = [
  "packages/relkit/tests/database/conformance/",
  "integrations/packages/postgres/tests/conformance/labs-",
  "integrations/packages/mysql/tests/conformance/capabilities-",
  "integrations/packages/mongodb/tests/conformance/capabilities-",
];

/**
 * Builds a row whose tests are its databases' tests on every Tier 1 runtime.
 * @param databases - Tests per database, or why a database does not offer the capability.
 * @param paths - Path prefixes of the capability's code. @param bunOnly - Tests of the Bun leg only.
 */
function capability(
  databases: FeatureCoverage["databases"] & object,
  paths: readonly string[],
  bunOnly: readonly string[] = [],
): FeatureCoverage {
  const tests = [
    ...new Set(
      Object.values(databases).flatMap((listed: DatabaseTests) =>
        "notOffered" in listed ? [] : listed,
      ),
    ),
  ];
  return {
    kind: "runtime",
    tests: { bun: [...tests, ...bunOnly], node22: tests, node24: tests },
    databases,
    paths: [...paths, ...SCRIPTS],
  };
}

/** The four rows, by the feature's name in the maturity table. */
export const DATABASE_CAPABILITIES: Readonly<Record<string, FeatureCoverage>> = {
  "Database filters": capability(
    { sqlite: [SQLITE], postgres: [POSTGRES], mysql: [MYSQL], mongodb: [MONGODB] },
    [`${DATABASE}entity-filters`, "packages/relkit/tests/database/filters"],
  ),
  "Read replicas": capability(
    {
      sqlite: {
        notOffered: "SQLite has no replicas: `replicas` on a `sqlite()` entry is a type error.",
      },
      postgres: [conformance("postgres", "replica")],
      mysql: [conformance("mysql", "replica")],
      mongodb: [conformance("mongodb", "replica")],
    },
    [
      `${DATABASE}replica-`,
      `${DATABASE}causal-`,
      "packages/client/src/causal-fetch.ts",
      ...["postgres", "mysql", "mongodb"].flatMap((name) => [
        `integrations/packages/${name}/src/replicas.ts`,
        `integrations/packages/${name}/tests/replica-harness.ts`,
        conformance(name, "replica"),
      ]),
      "tests/integration/database-replicas",
    ],
    [SERVED_REPLICAS],
  ),
  "Database views": capability(
    {
      sqlite: [SQLITE_VIEWS],
      postgres: [POSTGRES],
      mysql: [MYSQL],
      mongodb: {
        notOffered:
          "MongoDB runs no SQL: a view is refused with RELKIT_DB_VIEW_DIALECT, which its capability script checks.",
      },
    },
    [`${DATABASE}define-view`, "packages/relkit/tests/database/views"],
  ),
  "Entity hooks and audit trail": capability(
    { sqlite: [SQLITE], postgres: [POSTGRES], mysql: [MYSQL], mongodb: [MONGODB] },
    [
      `${DATABASE}entity-lifecycle`,
      `${DATABASE}entity-hooks`,
      `${DATABASE}audit-`,
      "packages/relkit/tests/database/hooks-audit",
      "packages/relkit/tests/database/audit-",
    ],
  ),
};
