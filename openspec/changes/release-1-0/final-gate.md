# Final gate

Verification that was skipped during the sections and runs once at the end (see the header of `tasks.md`). A section session adds a line when it skips a check a task names. Section 5 runs every line.

## Added by the sections

| Task | What was skipped | How to run it | Result |
| --- | --- | --- | --- |
| 3.4 | `bun run test:integration` and `bun run test:generator` at the candidate, after sections 1 to 3 (both passed on Bun on 2026-12-10, at the 3.4 commit) | `bun run test:integration`, then `bun run test:generator` | |
| 3.3 | The database suites on Node 22 and Node 24 (`where-operators.test.ts` on Postgres and MySQL is a 3.2 line; on Bun the test and `tests/database/vitest.config.ts` passed; one run of the latter failed once in `audit-key.test.ts` "a composite primary key is recorded whole" and passed on the rerun and alone) | `bun x vitest run --config tests/database/vitest.config.ts` in `packages/relkit` on each Node | |
| 3.2 | The lock and connection codes on Node 22 and Node 24 (both passed on Bun on 2026-12-10, with Postgres 16 and MySQL 8.4 containers) | `node --experimental-strip-types integrations/packages/postgres/tests/conformance/labs-conformance.ts` with `RELKIT_TEST_POSTGRES_URL`, and `integrations/packages/mysql/tests/conformance/capabilities-conformance.ts` with `RELKIT_TEST_MYSQL_URL`, after building `relkit` and both drivers | |
| 3.2 | `sql-errors.test.ts` and `where-operators.test.ts` on Postgres, and `where-operators.test.ts` on MySQL, on Node 22 and Node 24 (passed on Bun and on the local Node on 2026-12-10) | `vitest run --config packages/relkit/tests/database/contract-postgres/vitest.config.ts` and the MySQL one, as `scripts/runtime-features.sh` runs them | |
| 3.1 | `migrations.test.ts` on Postgres and MySQL on Node 22 and Node 24 (passed on Bun on 2026-12-10, and failed as it should with each recorded `.snapshot.json` hidden) | `vitest run --config packages/relkit/tests/database/contract-postgres/vitest.config.ts` and the MySQL one on each Node, as `scripts/runtime-features.sh` runs them | |
