# Final gate

Verification that was skipped during the sections and runs once at the end (see the header of `tasks.md`). A section session adds a line when it skips a check a task names. Section 5 runs every line.

## Added by the sections

| Task | What was skipped | How to run it | Result |
| --- | --- | --- | --- |
| 3.4 | `bun run test:integration` and `bun run test:generator` at the candidate, after sections 1 to 3 (both passed on Bun on 2026-12-10, at the 3.4 commit) | `bun run test:integration`, then `bun run test:generator` | |
| 3.3 | `where-operators.test.ts` on Postgres and MySQL, and the database suites on Node 22 and Node 24 (on Bun the test and `tests/database/vitest.config.ts` passed; one run of the latter failed once in `audit-key.test.ts` "a composite primary key is recorded whole" and passed on the rerun and alone) | Add `where-operators.test.ts` to the includes of `contract-postgres` and `contract-mysql`, or run it with `RELKIT_CONTRACT_DATABASE`; `bun x vitest run --config tests/database/vitest.config.ts` in `packages/relkit` on each Node | |
