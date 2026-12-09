/** Test files and path lists several rows of the Core coverage table name. */
import type { FeatureCoverage } from "./maturity-coverage.types.js";

export const core = (name: string): string => `tests/core-app/tests/${name}.test.ts`;
export const tool = (name: string): string => `tests/core-app/tools/${name}.mjs`;
export const api = (name: string): string =>
  `templates/default/v1/api/tests/integration/${name}.route.test.ts`;
export const relkit = (...areas: readonly string[]): string[] =>
  areas.flatMap((area) => [`packages/relkit/src/${area}/`, `packages/relkit/tests/${area}/`]);
export const app = (...paths: readonly string[]): string[] =>
  paths.map((path) => `tests/core-app/src/${path}/`);
export const everywhere = (...tests: readonly string[]): FeatureCoverage["tests"] => ({
  bun: tests,
  node22: tests,
  node24: tests,
});

export const NODE_CREATION = "scripts/node-creation-smoke-run.ts";
export const LOCAL = "packages/testing/tests/conformance/local-providers-conformance.mjs";
export const LOCAL_REALTIME = "packages/testing/tests/conformance/local-realtime-conformance.mjs";
export const REDIS = "integrations/packages/redis/tests/runtime-conformance.test.ts";
export const POSTGRES = "integrations/packages/postgres/tests/conformance/postgres-conformance.ts";
export const VECTOR = "integrations/packages/postgres/tests/conformance/vector-conformance.ts";
export const MYSQL = "integrations/packages/mysql/tests/conformance/mysql-conformance.ts";
export const MONGODB = "integrations/packages/mongodb/tests/conformance/mongodb-conformance.ts";
export const S3 = "integrations/packages/s3/tests/conformance/s3-conformance.mjs";
export const AGENT_CONFORMANCE = ["langchain", "ai-sdk"].map(
  (name) => `integrations/packages/${name}/tests/conformance/agent-conformance.ts`,
);

/**
 * The query builder's contract tests (D13) on each SQL database: the files on SQLite, and on
 * Postgres and MySQL the config that runs them there. The "Database module" row's other tests are
 * SQLite's and the driver rows'.
 */
const CONTRACT = "packages/relkit/tests/database/contract";
export const QUERY_BUILDER_CONTRACT = {
  sqlite: [`${CONTRACT}/query-builder.test.ts`, `${CONTRACT}/query-builder-scope.test.ts`],
  postgres: [`${CONTRACT}-postgres/vitest.config.ts`],
  mysql: [`${CONTRACT}-mysql/vitest.config.ts`],
  mongodb: { notOffered: "MongoDB has no query builder: a type error (D13)." },
} as const;

export const QUERY_BUILDER_FILES = [
  ...QUERY_BUILDER_CONTRACT.sqlite,
  ...QUERY_BUILDER_CONTRACT.postgres,
  ...QUERY_BUILDER_CONTRACT.mysql,
];

/**
 * The suites of `runtime-features.sh` that run the database capabilities: one per database in the
 * `features` job, and the read replicas of the three servers in the `database-replicas` job.
 */
export const DATABASE_CAPABILITY_SUITES = [
  "sqlite-capabilities",
  "postgres-capabilities",
  "mysql-capabilities",
  "mongodb-capabilities",
  "database-replicas",
] as const;

/** The Core rows of the database drivers and vector search, each with its conformance suite. */
export const DATABASE_DRIVERS: Readonly<Record<string, FeatureCoverage>> = {
  "MySQL database": {
    kind: "provider",
    tests: everywhere(MYSQL),
    suites: ["mysql-capabilities", "database-replicas"],
    paths: ["integrations/packages/mysql/"],
  },
  "MongoDB database": {
    kind: "provider",
    tests: everywhere(MONGODB),
    suites: ["mongodb-capabilities", "database-replicas"],
    paths: ["integrations/packages/mongodb/", "packages/relkit/src/database/mongo-"],
  },
  "Vector search": {
    kind: "provider",
    // The MongoDB conformance runs its vector search against mongodb-atlas-local in CI.
    tests: everywhere(VECTOR, MONGODB),
    paths: [
      "packages/relkit/src/database/vector",
      "integrations/packages/postgres/tests/conformance/vector-",
    ],
  },
};
