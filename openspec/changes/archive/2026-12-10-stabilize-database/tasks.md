# Tasks

> Started on 2026-12-08 by the owner's word. One session per phase, run in order by the lead session, on the branch `feat/stabilize-database-and-release-1-0` in the main checkout (no worktree).
> Phases 1 to 8 are the pull request rel-kit/relkit#249 and release `0.14.0`. On 2026-12-10 the change was split: the logistics trial on `0.14.0` (was 8.5) and the 1.0 release (was phases 9 and 10) are the change `release-1-0`, and this change was renamed from `stabilize-database-and-release-1-0` to `stabilize-database`.
> **Verification runs once, at the end.** During a phase a task runs only its own narrow check, once, on Bun: the type-check of the package it touched and the test file it wrote or changed. No `prepush`, no `ci-local`, no full suite, no Node 22 or Node 24 run, no GitHub run. Where a task's text names one of those, the session does the work, runs the narrow check, and adds the skipped verification as a line to `final-gate.md`. A box is checked when the work is done and its narrow check passed. Phase 8 runs everything in `final-gate.md` once.
> **Nobody waits for the owner.** A decision a task gives to the owner is made by the lead session from the design and the measurements and recorded in `lead-decisions.md` for the owner to read later. A phase session does not stop and does not message anyone: it decides what the design settles, records it there, and for a real blocker it leaves that task open with one line of why, finishes the rest of the phase, and names the blocker in its final report. The lead resolves it before the next phase.
> A test that is added for existing behaviour is first seen to fail when that behaviour is broken on purpose. Keep files at or under 250 lines and add one changeset per package touched. One heavy job at a time on the development machine. Each phase has a time budget of two hours, and phases 2 and 3 of four hours each; diagnose with the smallest reproduction. Past the budget: commit what is proven, report the gap, stop.
> Every docs-site update of this change is recorded in `release-1-0/docs-notes.md`.
> Commit after each task, with its box checked in the same commit. Reserved for the owner: pushes, pull requests, merges, the version pull request and anything on npm.

## 1. Baseline and decisions

- [x] 1.1 Read "Decisions by the owner" in the design and verify the tasks below agree with each of them; a question that comes up during the work is decided from the design and recorded in `lead-decisions.md`.
- [x] 1.2 Record in `evidence/report.md`, without machine paths: every test of the four capabilities, its runner, which workflow runs it today, and its duration on the development machine on Bun, Node 22 and Node 24.
- [x] 1.3 Run today's proofs once as they are (`labs-conformance.ts` of `relkit` and of Postgres, the three `replica-conformance.ts` scripts and `tests/integration/database-replicas.test.ts`, with `RELKIT_TEST_DOCKER=1`) on the three runtimes; record every failure with its runtime and database.
- [x] 1.4 Fill the table of D4: run each capability on each database that has no proof today (filters, views, hooks and the audit trail on MySQL and on MongoDB; views on SQLite and MySQL by kind) and record pass, fail or cannot be offered, with the reason.
- [x] 1.5 List every `@deprecated` API of the published packages, with the version and date from the changelog since when it is deprecated: the three with a `RELKIT_DEPRECATED_*` code, `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`; verify with the code that each still works as documented.
- [x] 1.6 List every use of `relkit/database/advanced` in the packages, the examples and the templates, and name the replacement of each: the query builder of D13 or `database.query`. The logistics application is outside this repository and is covered by its trial in `release-1-0`. A use with no replacement goes into `lead-decisions.md` with a recommendation.

## 2. The surface and the formats

- [x] 2.1 Verify `surface-review.md`, which the owner approved on 2026-12-08, against the source: every public name of the four capabilities is in it (options, functions, types, error codes, span attributes, header and cookie names, the audit entity and its columns). A name it misses gets a verdict in `lead-decisions.md`.
- [x] 2.2 Apply its seven changes, with one changeset per change that shows `Before:` and `After:` code spans: `databaseAccess: "read"`, `kind` on `defineView`, filter params typed from the callback and checked by `withFilters` and a read's `filters`, hook arguments typed from the entity, the table `relkit_audit_records`, `relkit.database.target_reason`, and `enabled` on a filter. Add a type test that a misspelled filter param and a misspelled hook field do not compile. Verify `bun run test:types`, the package type-checks and `bun scripts/breaking-migrations.ts`.
- [x] 2.3 Sign the causal token (D3): `v1.<payload>.<signature>` with HMAC-SHA256 and the key of `RELKIT_CAUSAL_SECRET`, the current and the previous key accepted, the generated client unchanged. A token with a bad signature, an unknown version or an unreadable payload is treated as no token. With replicas declared and no key, a production start fails with a coded error in the diagnostics catalog; development uses a key of the process. Add a test for each case, one that a forged far-ahead position reads from a replica without waiting, and one that a token survives a key rotation; see each fail when its rule is removed.
- [x] 2.4 Add `key` to the audit record (D3): the primary key of the row as JSON, also when the write is addressed by another unique key, and an ObjectId as text on a `mongo()` entry. Add tests on each database: insert, update, upsert and delete record the key, a composite key is recorded whole, and no other value is stored. Add a test that audit records written by `0.13.1` are read with an empty key after the generated migration ran, on SQLite and Postgres, and a test that a failed audit insert undoes its write.
- [x] 2.5 Add the span attributes to the documented telemetry names in the source header of the database telemetry.
- [x] 2.6 Right after 2.2, measure what the typed filter params and hook arguments cost: the peak memory `relkit check` adds and the reload time, at 100 functions, with the development-loop benchmark on the development machine, before and after 2.2. Record both in `evidence/report.md`. If either moves toward its 1.0 budget by more than a tenth, simplify the types before continuing.

## 3. MikroORM stays inside, and the query builder

- [x] 3.1 List each place where Core passes a value to or from MikroORM unchanged (D12): the operators of `where`, ordering and relation loading, `sql` and `raw`, error classes, returned rows. Give each a type RelKit declares and a contract test that names no MikroORM symbol; verify every database error that reaches a handler has a `RELKIT_DB_*` code.
- [x] 3.2 Give `relkit/database/migrations` a `Migration` class RelKit owns, with the members the generator writes; verify the migration files of the commerce example and the templates run unchanged, and list in the changeset any member of MikroORM's class that is no longer there.
- [x] 3.3 Add a check to `bun run check` that reads the emitted declarations reachable from every Core entry point and fails, with the entry and the type, when one names a `@mikro-orm/*` type. Add a contract test that unchanged entities produce no new migration. See the check fail on today's `Migration` re-export before 3.2.
- [x] 3.4 List the queries the commerce example and the logistics application need that the repositories cannot write. From them, propose the method list of the query builder (D13) as a table: each method, its arguments, its result type and the query that needs it. Record the table in `lead-decisions.md` before building; the lead approves it in the owner's place.
- [x] 3.5 Build `queryBuilder(database, Entity)` in `relkit/database` by the approved table: a class RelKit declares, MikroORM's builder as a private field, the invocation's session and transaction, enabled filters applied at the entry and failing closed, and a type error on a `mongo()` database. Verify the check of 3.3 passes on it and `bun run test:types`.
- [x] 3.6 Add contract tests that name no MikroORM symbol: one per method and one per aggregate helper, a tenant filter that hides another tenant's rows and fails closed without params, and a query that rolls back with the invocation. Run them on SQLite, Postgres and MySQL; see each fail when its method is broken on purpose.
- [x] 3.7 Remove `relkit/database/advanced` (D12): its entry point in the package's exports, `advanced.ts`, `advanced-orm.ts`, its tests, its entry in `LABS_SOURCES_BY_FEATURE`, and rewrite each use of 1.6 in the packages, examples and templates with its replacement. Add a note that names this change to `docs/adr/0010-mikroorm-database-module.md` and a changeset with `Before:` and `After:` code spans. Verify the build, the package export check, `bun run test:types` and that the check of 3.3 passes with no exemption.

## 4. Every database

- [x] 4.1 For each cell of D4 that failed in 1.4 and can be offered, fix it; verify its test on Bun, Node 22 and Node 24.
- [x] 4.2 For each cell that cannot be offered, make declaring it a type error, or a coded error at start where types cannot express it, with the code in the diagnostics catalog; verify the error has the four parts `WRITING.md` requires and add a type or start test.
- [x] 4.3 Extend the driver conformance so MySQL and MongoDB each have a capability script that covers what they offer, as Postgres has; verify each passes on the three runtimes with `RELKIT_TEST_DOCKER=1`.

## 5. Tier 1 tests in CI

- [x] 5.1 Add the capability conformance scripts to the legs of `core-runtimes.yml` that start SQLite, Postgres, MySQL and MongoDB, limited by path on pull requests in `scripts/ci-scope-table.ts`; verify with `actionlint` and with `bun scripts/ci-local.ts` on the job.
- [x] 5.2 Add the replica job of D5: a Postgres primary with a streaming replica, a MySQL source and replica with `gtid_mode=ON`, a MongoDB replica set with a secondary; run the three `replica-conformance.ts` scripts and `tests/integration/database-replicas.test.ts` on Bun, Node 22 and Node 24, with a 120-second `afterEach` limit where a test stops a container.
- [x] 5.3 Verify on GitHub, through a dispatched run of the branch, that both pass on the three runtimes and that a deliberately failing step fails the gate; record the time of each leg and split the job by database if a leg passes eight minutes.
  Waits for the owner's push; runs in phase 8.
- [x] 5.4 Add the four rows to `scripts/maturity-coverage-table.ts` with a test for each database the row is offered on (D4); verify `bun scripts/maturity-coverage.ts` reports each row covered on Bun, Node 22 and Node 24 by a nightly workflow, and that it fails and names the database when the test of one database is removed.
- [x] 5.5 Run the contract tests of 3.6 in the legs of `core-runtimes.yml` that start SQLite, Postgres and MySQL, on Bun, Node 22 and Node 24, and name them in the coverage of the "Database module" row; verify the coverage check fails when they are removed.

## 6. Samples and the dependency policy

- [x] 6.1 Add to `examples/commerce` a tenant filter, an audited entity with a hook, and a view over orders, in a new migration that keeps the applied history; verify its tests, `relkit check`, type-check and a fresh `relkit dev --prepare`.
- [x] 6.3 Write the MikroORM section of `docs/dependencies.md` (D7); verify `bun run check` (dependency policy).
- [x] 6.5 Add one query to the commerce example that uses the query builder, covered by its tests.

## 7. The move to Core

- [x] 7.1 Verify first that every cell of D4 is tested in CI on the three runtimes or refused with a tested error, and that none is "to be decided"; do not start the move otherwise. Change the four rows in `scripts/maturity-features.ts`, remove their entries from `LABS_SOURCES_BY_FEATURE`, remove their `@experimental` tags and Labs notes, make the edits `bun scripts/maturity.ts` forces, and update `tests/unit/maturity.test.ts` and `tests/unit/maturity-database-labs.test.ts`.
- [x] 7.2 Verify `bun scripts/maturity.ts` and `bun scripts/maturity-coverage.ts`.
- [x] 7.3 Add the changeset that states the move and what Core covers for each capability; verify `bun run changeset status`.

## 8. Proof of the move

- [x] 8.1 Run `bun run prepush`, `bun run test:types`, `bun run test:packages`, `bun run test:integration` and `openspec validate --specs`; verify each passes.
  Each passes on 2026-12-09 after the fixes `final-gate.md` names, except 8 tests of `test:integration`, which fail the same way on `b8213cbf7` (lead decision 38).
- [x] 8.2 Prove on a created `api` project and on the commerce example, installed from this branch's packed tarballs, on Bun and Node 24 with Postgres: a tenant filter hides another tenant's rows and fails closed without params, a hook that throws undoes its write, an audit record names the fields and holds no value, and a view is read after a generated migration.
  Each passes on 2026-12-09 on Bun and Node 24 (`evidence/report.md`), after the fix of a view's integer field on Postgres (`8c71a8653`).
- [x] 8.3 Prove on the same projects with a real Postgres replica: a read after a write in the next request returns the written row while replay is paused, and reads from the replica once it has caught up.
  Each passes on 2026-12-09 on Bun and Node 24 with a streaming Postgres replica (`evidence/report.md`).
- [x] 8.4 Review the diff, verify every task above on the pull request, and hand the `0.14.0` release to the owner.
  Done on 2026-12-10: the diff since `b8213cbf7` was reviewed, the local gate passed, the dispatched Core nightly passed on Bun, Node 22 and Node 24 (run 48470883835), and rel-kit/relkit#249 is green. The hand-over is in `final-gate.md`; what follows `0.14.0` (the logistics trial, the open follow-ups and the 1.0 release) is the change `release-1-0`.
