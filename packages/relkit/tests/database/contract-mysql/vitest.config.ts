/**
 * The contract tests on MySQL: the query builder, the `where` operators and the recorded
 * migrations of `fixtures/migrations-mysql`, each on a fresh database of the server of
 * `RELKIT_TEST_MYSQL_URL` (`contract/harness.ts`). Not `sql-errors.test.ts`: an enum is a native
 * `ENUM` here, so a value outside it is no check violation. The `mysql-capabilities` suite of
 * `scripts/runtime-features.sh` runs it on each Tier 1 runtime; the database project runs the same
 * tests on SQLite. Its own folder keeps `scripts/maturity-workflows.ts` from counting the other
 * contract files as run by this config.
 */
import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: resolve(import.meta.dirname, "../../.."),
  test: {
    dir: resolve(import.meta.dirname, "../../.."),
    include: [
      "tests/database/contract/query-builder*.test.ts",
      "tests/database/contract/where-operators.test.ts",
      "tests/database/contract/migrations.test.ts",
    ],
    env: { RELKIT_CONTRACT_DATABASE: "mysql" },
  },
});
