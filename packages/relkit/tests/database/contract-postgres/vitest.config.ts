/**
 * The contract tests on Postgres: the query builder, the coded errors, the `where` operators and
 * the recorded migrations of `fixtures/migrations-postgres`, each on a fresh database of the
 * server of `RELKIT_TEST_POSTGRES_URL` (`contract/harness.ts`). The `postgres-capabilities` suite
 * of `scripts/runtime-features.sh` runs it on each Tier 1 runtime; the database project runs the
 * same tests on SQLite. Its own folder keeps `scripts/maturity-workflows.ts` from counting the
 * other contract files as run by this config.
 */
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: resolve(import.meta.dirname, "../../.."),
  test: {
    dir: resolve(import.meta.dirname, "../../.."),
    include: [
      "tests/database/contract/query-builder*.test.ts",
      "tests/database/contract/sql-errors.test.ts",
      "tests/database/contract/where-operators.test.ts",
      "tests/database/contract/migrations.test.ts",
    ],
    env: { RELKIT_CONTRACT_DATABASE: "postgres" },
  },
});
