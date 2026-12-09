# Final gate

Verification that was skipped during the phases and runs once at the end (see the header of `tasks.md`). A phase session adds a line when it skips a check a task names. Phase 8 runs every line for the first pull request, phase 10 for the second.

## Always

| Check | Command |
| --- | --- |
| Repository gate | `bun run prepush` |
| Types | `bun run test:types` |
| Packages | `bun run test:packages` |
| Integration | `bun run test:integration` |
| Specifications | `openspec validate --specs` |
| Pull request workflow, locally | `bun scripts/ci-local.ts` |
| Core runtime workflow on GitHub, Bun, Node 22 and Node 24 | dispatched run of the branch, after the owner pushes |

## Added by the phases

| Task | Skipped check | Command |
| --- | --- | --- |
| 1.2, 1.3 | Today's proofs on Node 22 and Node 24 (durations and failures) | The capability and replica jobs of `core-runtimes.yml` on the dispatched run, or by hand: `RELKIT_TEST_DOCKER=1 node --import tsx <script>` for each script of the baseline in `evidence/report.md` |
| 1.4 | The three new capability scripts on Node 22 and Node 24 | `node --experimental-strip-types` on `integrations/packages/mysql/tests/conformance/capabilities-conformance.ts`, `integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts` and `packages/relkit/tests/database/conformance/views-conformance.ts`, after phase 4 made them pass |
| 2.2 | The type fixtures and editor assertions as one suite | `bun run test:types` (the fixtures alone passed: `bun x tsc -p tests/types/tsconfig.json`) |
| 2.2 | The guides' examples and the generated API reference with the renamed options | `bun run test:docs`, `bun test ./tests/phase0-docs-imports.ts` and `bun run generate:check`; the guides in `apps/docs` still show `database: "read"`, `view: true`, `default: true`, `audit_records` and `relkit.database.target.reason` |
| 2.2 | The renamed options in the capability scripts that need a container | `integrations/packages/postgres/tests/conformance/labs-conformance.ts`, and the MySQL and MongoDB `capabilities-conformance.ts`, with `RELKIT_TEST_DOCKER=1` or their URLs |
| 2.2 | The four Vitest capability files on Node 22 and Node 24 | `bun x vitest run` in `packages/relkit` on `tests/database/filters.test.ts`, `hooks-audit.test.ts`, `views.test.ts` and `replicas.test.ts` |
| 2.6 | The memory and reload budgets with the typed filters and hooks, at 100 functions | The development-loop benchmark in the container, three runs, on the quiet reference machine; compare with the last report on `main` |
| 2.3 | The signed token on the MySQL and MongoDB pairs (the Postgres pair and `tests/integration/database-replicas.test.ts` passed on Bun) | `RELKIT_TEST_DOCKER=1 bun integrations/packages/mysql/tests/conformance/replica-conformance.ts` and the MongoDB one |
| 2.3 | The token tests on Node 22 and Node 24 | `bun x vitest run tests/database/causal-token.test.ts` in `packages/relkit` |
| 2.3, 2.5 | The generated files of `apps/docs` were regenerated in phase 2 and `generate:check` passed then; run it again after the later phases | `bun --cwd=apps/docs run generate:check` |
| 2.4 | The audit key on MySQL and MongoDB, the ObjectId as text included (SQLite and Postgres passed on Bun) | The MySQL and MongoDB `capabilities-conformance.ts`, with `RELKIT_TEST_MYSQL_URL` and `RELKIT_TEST_MONGO_URL` |
| 2.4 | A `0.13.1` record read after the upgrade's migration on Postgres (it passed on SQLite) | Add the case of `packages/relkit/tests/database/audit-key.test.ts` to the Postgres capability script in phase 4.3, then run it with `RELKIT_TEST_DOCKER=1` |
| 2.4 | The audit key tests on Node 22 and Node 24 | `bun x vitest run tests/database/audit-key.test.ts` in `packages/relkit` |
| 3.3 | The migration contract test on Node 22 and Node 24 (it passed on Bun) | `node node_modules/vitest/vitest.mjs run tests/database/contract/migrations.test.ts` in `packages/relkit` |
| 3.3 | The migration contract on Postgres and MySQL: the recorded folder of `packages/relkit/tests/database/contract/fixtures/migrations` is SQLite's | Record one folder per database with the driver's harness in phase 5.5, then run the same test |
| 3.3 | The MikroORM declaration scan inside the whole check | `bun run check` (the scan alone: `bun run scripts/orm-declarations.ts`; its test: `bun test scripts/tests/orm-declarations.test.ts`) |
| 3.2 | Existing migration files of the examples, the templates and the container fixtures with RelKit's `Migration` (the SQLite contract tests and `packages/relkit/tests/database/migrations.test.ts` passed on Bun and Node) | `bun run test:examples`, `bun run test:generator`, and the driver packages' `database-migrations.test.ts` and conformance scripts with `RELKIT_TEST_DOCKER=1` |
| 3.2 | The MongoDB `Migration` class against a replica set | `bun test integrations/packages/mongodb/tests/database-migrations.test.ts integrations/packages/mongodb/tests/database-vector.test.ts` with `RELKIT_TEST_MONGO_URL`, and `mongodb-conformance.ts` |
| 3.2 | `relkit db migrate` and the auth migration through `relkit/database/server` | `bun run test:compiler` and the CLI's migrate tests in `bun run test:packages` |
| 3.2 | `createTestDatabase` returning `TestDatabase` | `bun test packages/testing/tests/application` and `bun run test:examples` (`examples/data-model/tests/registration.test.ts`) |
| 3.1 | The contract tests on Node 22 and Node 24 (they passed on Bun, and on the development machine's Node) | `node node_modules/vitest/vitest.mjs run tests/database/contract` in `packages/relkit` |
| 3.1 | The error codes on Postgres, MySQL and MongoDB: each driver names its failures its own way, and `RELKIT_DB_LOCK_CONFLICT`, `RELKIT_DB_CONNECTION_FAILED`, `$ilike` and `$exists` have no SQLite test | Add the cases of `sql-errors.test.ts` to the three capability scripts in phase 4.3, then run them with `RELKIT_TEST_DOCKER=1` |
| 3.1 | Suites that may assert on an error's class or message after the recoding | `bun run test:packages`, `bun run test:integration`, `bun run test:examples` |
| 3.1 | The error pages of the seven new codes and the reference of `DatabaseError` | `bun --cwd=apps/docs run generate:check` (regenerated once at the end of phase 3) |
| 3.5 | The type tests of the query builder in the repository's type suite | `bun run test:types` |
| 3.6 | The query builder's contract tests on Postgres and MySQL: a sum and an avg return a string or a decimal there, `count` runs over a derived table, and Postgres refuses an output name inside `having` (the builder repeats the expression) | the runners of task 5.5: `query-builder.test.ts` and `query-builder-scope.test.ts` on the legs that start Postgres and MySQL |
| 3.6 | The query builder's contract tests on Node 22 and Node 24 (they passed on Bun, and on the development machine's Node) | `node node_modules/vitest/vitest.mjs run tests/database/contract` in `packages/relkit` |
| 3.7 | The type suite and the docs checks after `relkit/database/advanced` left the exports; `models.mdx` lines 100 to 101 still name `entityManager` in prose (the docs rewrite owns it, `docs-notes.md`) | `bun run test:types`, `bun run test:docs`, `bun --cwd=apps/docs run generate:check` |
| 3.5 | Contract tests on Bun only during the phase; `tests/database/query.test.ts` uses a Node-only fixture and ran on Node | `bun run test:packages` |
| 4.1 | The SQLite `labs-conformance.ts` (filters, hooks and audit) and the Postgres `labs-conformance.ts` (views, filters, hooks and audit) on Node 22 and Node 24 (both passed on Bun) | `node --experimental-strip-types packages/relkit/tests/database/conformance/labs-conformance.ts`; `RELKIT_TEST_DOCKER=1 node --experimental-strip-types integrations/packages/postgres/tests/conformance/labs-conformance.ts` |
| 4.2 | The refusal contract test and the SQLite views script on Node 22 and Node 24 (both passed on Bun); the type fixture in the whole type suite (`tests/types` alone passed) | `node node_modules/vitest/vitest.mjs run tests/database/contract/dialect-capabilities.test.ts` in `packages/relkit`; `node --experimental-strip-types packages/relkit/tests/database/conformance/views-conformance.ts`; `bun run test:types` |
| 4.2 | Suites that may open a service with a view the new start check refuses | `bun run test:packages`, `bun run test:integration`, `bun run test:examples` |
| 4.3 | The MySQL and MongoDB capability scripts on Node 22 and Node 24 (both passed on Bun) | `RELKIT_TEST_MYSQL_URL=… node --experimental-strip-types integrations/packages/mysql/tests/conformance/capabilities-conformance.ts`, and the MongoDB one with `RELKIT_TEST_MONGO_URL` |
| 4.3 | The coded errors still without a test on any database: `RELKIT_DB_LOCK_CONFLICT` and `RELKIT_DB_CONNECTION_FAILED`, and the Postgres cases of `sql-errors.test.ts` (the 3.1 row) | Add them to the Postgres `labs-conformance.ts` and a lock test to a driver script, then run with the database |
| 5.1 | The four capability suites (`sqlite-capabilities`, `postgres-capabilities`, `mysql-capabilities`, `mongodb-capabilities`) in the `features` job on Bun, Node 22 and Node 24. `ci-local` leaves the `features` job to GitHub (`LEFT_OUT` in `scripts/ci-local.ts`), so only a GitHub run proves it | Dispatch `core-nightly.yml` on the branch (`gh workflow run core-nightly.yml --ref feat/stabilize-database-and-release-1-0`), and the pull request's `checks.yml` run; by hand on one leg: `RUNTIME=node scripts/runtime-features.sh <suite>` with the URLs of the job's `env` |
| 5.1 | The scope and selection jobs with the new suites, locally | `bun scripts/ci-local.ts` |
| 5.2 | The `database-replicas` job of `core-runtimes.yml` on Bun, Node 22 and Node 24: the three `replica-conformance.ts` scripts and, on the Bun leg, `tests/integration/database-replicas.test.ts` with its 120-second `afterAll` limit. `ci-local` leaves this job to GitHub (its harnesses publish ports on the host) | The dispatched run of 5.3; by hand on one runtime: `RELKIT_TEST_DOCKER=1 RUNTIME=bun scripts/runtime-features.sh database-replicas`, then `RUNTIME=node` on Node 22 and Node 24 |
| 5.2 | `ci-local` with the new job left out (its unit test passed) | `bun scripts/ci-local.ts --full` must list `database-replicas` as skipped, not failed |
| 5.3 | The dispatched GitHub run of the branch: the `features` job's four capability suites and the `database-replicas` job pass on Bun, Node 22 and Node 24; a deliberately failing step fails the gate; the time of each leg is recorded in `evidence/report.md`, and the replica job is split by database (one job per database, same suite split in `runtime-features.sh`) if a leg passes eight minutes (estimate: 6.5 minutes on Bun, 5.5 on Node, `lead-decisions.md` decision 33) | After the owner pushes: `gh workflow run core-nightly.yml --ref feat/stabilize-database-and-release-1-0`, then `gh workflow run core-nightly.yml --ref feat/stabilize-database-and-release-1-0 -f failing_fixture=true` for the failing step (the run must be red), and `gh run view <id> --json jobs --jq '.jobs[] \| [.name, .startedAt, .completedAt]'` for the leg times |
| 5.4 | The four capability rows covered on Bun, Node 22 and Node 24 by the nightly workflow, run for real (the check reads the workflows; it passed locally and named `mysql` when the MySQL script was taken out of `runtime-features.sh`) | `bun scripts/maturity-coverage.ts` in `bun run check`, and the nightly run of 5.3 |
| 5.5 | The query builder's contract tests on Postgres and MySQL, on Bun, Node 22 and Node 24, for the first time (SQLite passed on Bun and Node; the two server configs loaded their driver harnesses and stopped at the missing URL). Expect the cases the 3.6 row names: a sum and an avg as a string or a decimal, `count` over a derived table, an output name inside `having` | The `postgres-capabilities` and `mysql-capabilities` steps of the dispatched run; by hand: `RELKIT_TEST_POSTGRES_URL=… node node_modules/vitest/vitest.mjs run --config packages/relkit/tests/database/contract-postgres/vitest.config.ts`, and the MySQL one with `RELKIT_TEST_MYSQL_URL` |
| 5.5 | `packages/relkit` test types: `tsconfig.tests.json` fails on three errors in `tests/database/conformance/labs-conformance.ts` lines 119 and 120 (`db.accounts.insert` possibly undefined), from task 4.1, not from this phase | `bun --cwd=packages/relkit run typecheck` after the fix |
