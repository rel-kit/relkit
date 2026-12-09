# Tasks

> Started on 2026-12-08 by the owner's word. One session per phase, run in order by the lead session, on the branch `feat/stabilize-database-and-release-1-0` in the main checkout (no worktree).
> Phases 1 to 8 are the first pull request and release `0.14.0`. Phases 9 and 10 are the second and release `1.0.0`.
> **Verification runs once, at the end.** During a phase a task runs only its own narrow check, once, on Bun: the type-check of the package it touched and the test file it wrote or changed. No `prepush`, no `ci-local`, no full suite, no Node 22 or Node 24 run, no GitHub run. Where a task's text names one of those, the session does the work, runs the narrow check, and adds the skipped verification as a line to `final-gate.md`. A box is checked when the work is done and its narrow check passed. Phase 8 runs everything in `final-gate.md` once, and phase 10 does the same for the second pull request.
> **Nobody waits for the owner.** A decision a task gives to the owner is made by the lead session from the design and the measurements and recorded in `lead-decisions.md` for the owner to read later. A phase session does not stop and does not message anyone: it decides what the design settles, records it there, and for a real blocker it leaves that task open with one line of why, finishes the rest of the phase, and names the blocker in its final report. The lead resolves it before the next phase.
> A test that is added for existing behaviour is first seen to fail when that behaviour is broken on purpose. Keep files at or under 250 lines and add one changeset per package touched. One heavy job at a time on the development machine. Each phase has a time budget of two hours, and phases 2 and 3 of four hours each; diagnose with the smallest reproduction. Past the budget: commit what is proven, report the gap, stop.
> The docs site (`apps/docs`) is being rewritten in another session. Write no page, prose or example there. Record every docs update this change needs in `docs-notes.md`, in the commit that lands the code it describes. The only edit allowed in `apps/docs` is one a repository check forces, as small as the check allows, listed under "Forced edits" in that file.
> Commit after each task, with its box checked in the same commit. Reserved for the owner: pushes, pull requests, merges, the version pull request and anything on npm.

## 1. Baseline and decisions

- [x] 1.1 Read "Decisions by the owner" in the design and verify the tasks below agree with each of them; a question that comes up during the work is decided from the design and recorded in `lead-decisions.md`.
- [x] 1.2 Record in `evidence/report.md`, without machine paths: every test of the four capabilities, its runner, which workflow runs it today, and its duration on the development machine on Bun, Node 22 and Node 24.
- [x] 1.3 Run today's proofs once as they are (`labs-conformance.ts` of `relkit` and of Postgres, the three `replica-conformance.ts` scripts and `tests/integration/database-replicas.test.ts`, with `RELKIT_TEST_DOCKER=1`) on the three runtimes; record every failure with its runtime and database.
- [x] 1.4 Fill the table of D4: run each capability on each database that has no proof today (filters, views, hooks and the audit trail on MySQL and on MongoDB; views on SQLite and MySQL by kind) and record pass, fail or cannot be offered, with the reason.
- [x] 1.5 List every `@deprecated` API of the published packages, with the version and date from the changelog since when it is deprecated: the three with a `RELKIT_DEPRECATED_*` code, `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`; verify with the code that each still works as documented.
- [x] 1.6 List every use of `relkit/database/advanced` in the packages, the examples, the templates, and the docs, and name the replacement of each: the query builder of D13 or `database.query`. The logistics application is outside this repository and is covered by 8.5. A use with no replacement goes into `lead-decisions.md` with a recommendation.

## 2. The surface and the formats

- [x] 2.1 Verify `surface-review.md`, which the owner approved on 2026-12-08, against the source: every public name of the four capabilities is in it (options, functions, types, error codes, span attributes, header and cookie names, the audit entity and its columns). A name it misses gets a verdict in `lead-decisions.md`.
- [x] 2.2 Apply its seven changes, with one changeset per change that shows `Before:` and `After:` code spans: `databaseAccess: "read"`, `kind` on `defineView`, filter params typed from the callback and checked by `withFilters` and a read's `filters`, hook arguments typed from the entity, the table `relkit_audit_records`, `relkit.database.target_reason`, and `enabled` on a filter. Add a type test that a misspelled filter param and a misspelled hook field do not compile. Verify `bun run test:types`, the package type-checks, the guides' examples and `bun scripts/breaking-migrations.ts`.
- [x] 2.3 Sign the causal token (D3): `v1.<payload>.<signature>` with HMAC-SHA256 and the key of `RELKIT_CAUSAL_SECRET`, the current and the previous key accepted, the generated client unchanged. A token with a bad signature, an unknown version or an unreadable payload is treated as no token. With replicas declared and no key, a production start fails with a coded error in the diagnostics catalog; development uses a key of the process. Add a test for each case, one that a forged far-ahead position reads from a replica without waiting, and one that a token survives a key rotation; see each fail when its rule is removed.
- [x] 2.4 Add `key` to the audit record (D3): the primary key of the row as JSON, also when the write is addressed by another unique key, and an ObjectId as text on a `mongo()` entry. Add tests on each database: insert, update, upsert and delete record the key, a composite key is recorded whole, and no other value is stored. Add a test that audit records written by `0.13.1` are read with an empty key after the generated migration ran, on SQLite and Postgres, and a test that a failed audit insert undoes its write.
- [x] 2.5 Add the span attributes to the documented telemetry names in the source the reference is generated from; regenerate only if `generate:check` requires it, and record the names in `docs-notes.md`.
- [x] 2.6 Right after 2.2, measure what the typed filter params and hook arguments cost: the peak memory `relkit check` adds and the reload time, at 100 functions, with the development-loop benchmark on the development machine, before and after 2.2. Record both in `evidence/report.md`. If either moves toward its 1.0 budget by more than a tenth, simplify the types before continuing.

## 3. MikroORM stays inside, and the query builder

- [x] 3.1 List each place where Core passes a value to or from MikroORM unchanged (D12): the operators of `where`, ordering and relation loading, `sql` and `raw`, error classes, returned rows. Give each a type RelKit declares and a contract test that names no MikroORM symbol; verify every database error that reaches a handler has a `RELKIT_DB_*` code.
- [x] 3.2 Give `relkit/database/migrations` a `Migration` class RelKit owns, with the members the generator writes and `docs-notes.md` lists; verify the migration files of the commerce example, the templates and the docs run unchanged, and list in the changeset any member of MikroORM's class that is no longer there.
- [x] 3.3 Add a check to `bun run check` that reads the emitted declarations reachable from every Core entry point and fails, with the entry and the type, when one names a `@mikro-orm/*` type. Add a contract test that unchanged entities produce no new migration. See the check fail on today's `Migration` re-export before 3.2.
- [x] 3.4 List the queries the commerce example and the logistics application need that the repositories cannot write. From them, propose the method list of the query builder (D13) as a table: each method, its arguments, its result type and the query that needs it. Record the table in `lead-decisions.md` before building; the lead approves it in the owner's place.
- [x] 3.5 Build `queryBuilder(database, Entity)` in `relkit/database` by the approved table: a class RelKit declares, MikroORM's builder as a private field, the invocation's session and transaction, enabled filters applied at the entry and failing closed, and a type error on a `mongo()` database. Verify the check of 3.3 passes on it and `bun run test:types`.
- [x] 3.6 Add contract tests that name no MikroORM symbol: one per method and one per aggregate helper, a tenant filter that hides another tenant's rows and fails closed without params, and a query that rolls back with the invocation. Run them on SQLite, Postgres and MySQL; see each fail when its method is broken on purpose.
- [x] 3.7 Remove `relkit/database/advanced` (D12): its entry point in the package's exports, `advanced.ts`, `advanced-orm.ts`, its tests, its entry in `LABS_SOURCES_BY_FEATURE`, and rewrite each use of 1.6 in the packages, examples and templates with its replacement. In `apps/docs`, change only what a check forces and record the rest in `docs-notes.md`. Add a note that names this change to `docs/adr/0010-mikroorm-database-module.md` and a changeset with `Before:` and `After:` code spans. Verify the build, the package export check, `bun run test:types` and that the check of 3.3 passes with no exemption.

## 4. Every database

- [x] 4.1 For each cell of D4 that failed in 1.4 and can be offered, fix it; verify its test on Bun, Node 22 and Node 24.
- [x] 4.2 For each cell that cannot be offered, make declaring it a type error, or a coded error at start where types cannot express it, with the code in the diagnostics catalog; verify the error has the four parts `WRITING.md` requires and add a type or start test.
- [x] 4.3 Extend the driver conformance so MySQL and MongoDB each have a capability script that covers what they offer, as Postgres has; verify each passes on the three runtimes with `RELKIT_TEST_DOCKER=1`.

## 5. Tier 1 tests in CI

- [x] 5.1 Add the capability conformance scripts to the legs of `core-runtimes.yml` that start SQLite, Postgres, MySQL and MongoDB, limited by path on pull requests in `scripts/ci-scope-table.ts`; verify with `actionlint` and with `bun scripts/ci-local.ts` on the job.
- [x] 5.2 Add the replica job of D5: a Postgres primary with a streaming replica, a MySQL source and replica with `gtid_mode=ON`, a MongoDB replica set with a secondary; run the three `replica-conformance.ts` scripts and `tests/integration/database-replicas.test.ts` on Bun, Node 22 and Node 24, with a 120-second `afterEach` limit where a test stops a container.
- [ ] 5.3 Verify on GitHub, through a dispatched run of the branch, that both pass on the three runtimes and that a deliberately failing step fails the gate; record the time of each leg and split the job by database if a leg passes eight minutes.
  Waits for the owner's push; runs in phase 8.
- [x] 5.4 Add the four rows to `scripts/maturity-coverage-table.ts` with a test for each database the row is offered on (D4); verify `bun scripts/maturity-coverage.ts` reports each row covered on Bun, Node 22 and Node 24 by a nightly workflow, and that it fails and names the database when the test of one database is removed.
- [x] 5.5 Run the contract tests of 3.6 in the legs of `core-runtimes.yml` that start SQLite, Postgres and MySQL, on Bun, Node 22 and Node 24, and name them in the coverage of the "Database module" row; verify the coverage check fails when they are removed.

## 6. Samples and documentation

- [x] 6.1 Add to `examples/commerce` a tenant filter, an audited entity with a hook, and a view over orders, in a new migration that keeps the applied history; verify its tests, `relkit check`, type-check and a fresh `relkit dev --prepare`.
- [x] 6.2 Bring `docs-notes.md` up to date for the four guides with what was built: what Core covers (D1), the per-database offer (D4) as the table of 1.4 ended, the limits, and the final names. Mark each line `ready`. Write nothing in `apps/docs`.
- [x] 6.3 Write the MikroORM section of `docs/dependencies.md` (D7); verify `bun run check` (dependency policy).
- [x] 6.4 Verify `bun scripts/user-text.ts` on the files this change wrote, and that `docs-notes.md` lists every forced edit made in `apps/docs` so far.
- [x] 6.5 Add one query to the commerce example that uses the query builder, covered by its tests. Do not write its guide: bring the "Query builder guide" line of `docs-notes.md` up to date with the approved method list and one example per method, taken from the contract tests, and mark it `ready`.

## 7. The move to Core

- [x] 7.1 Verify first that every cell of D4 is tested in CI on the three runtimes or refused with a tested error, and that none is "to be decided"; do not start the move otherwise. Change the four rows in `scripts/maturity-features.ts`, remove their entries from `LABS_SOURCES_BY_FEATURE`, remove their `@experimental` tags and Labs notes, remove the Labs flag of the four guides only as far as `bun scripts/maturity.ts` requires and list it under "Forced edits", and update `tests/unit/maturity.test.ts`, `tests/unit/maturity-database-labs.test.ts` and `apps/docs/browser/labs.spec.ts` (a forced edit: list it too).
- [x] 7.2 Verify `bun scripts/maturity.ts`, `bun scripts/maturity-coverage.ts` and `generate:check`, and run the docs browser test on the development machine, because no workflow runs it.
- [x] 7.3 Add the changeset that states the move and what Core covers for each capability; verify `bun run changeset status`.

## 8. Proof of the move

- [x] 8.1 Run `bun run prepush`, `bun run test:types`, `bun run test:packages`, `bun run test:integration` and `openspec validate --specs`; verify each passes.
  Each passes on 2026-12-09 after the fixes `final-gate.md` names, except 8 tests of `test:integration`, which fail the same way on `b8213cbf7` (lead decision 38).
- [x] 8.2 Prove on a created `api` project and on the commerce example, installed from this branch's packed tarballs, on Bun and Node 24 with Postgres: a tenant filter hides another tenant's rows and fails closed without params, a hook that throws undoes its write, an audit record names the fields and holds no value, and a view is read after a generated migration.
  Each passes on 2026-12-09 on Bun and Node 24 (`evidence/report.md`), after the fix of a view's integer field on Postgres (`8c71a8653`).
- [x] 8.3 Prove on the same projects with a real Postgres replica: a read after a write in the next request returns the written row while replay is paused, and reads from the replica once it has caught up.
  Each passes on 2026-12-09 on Bun and Node 24 with a streaming Postgres replica (`evidence/report.md`).
- [ ] 8.4 Review the diff, verify every task above on the pull request, and hand the `0.14.0` release to the owner.
- [ ] 8.5 After `0.14.0` is published, upgrade the logistics application to it from npm: apply the seven renames, give one entity a tenant filter and an audit trail, write one of its reports with the query builder, and use it for a day. Record every problem; fix each in RelKit before phase 9. Continue with phase 9 after that and after the nightly and the creation canary passed on `0.14.0`.

## 9. The 1.0 wording and checks

- [ ] 9.1 Remove every deprecated API, so none enters 1.0: the three behind a `RELKIT_DEPRECATED_*` code, the alias `z` of `relkit/schema` (`relkit migrate` already rewrites it to `s`), and the Inspector's `dropped` and `producerDropped`. Verify first with 1.5 that each has been deprecated for at least one minor release, then that no `@deprecated` tag is left in a published package. Give each its old and new form in the changelog; keep its error page so an old code still resolves, and rewrite the samples that use it by hand; verify the affected suites.
- [ ] 9.2 Rewrite for a project at 1.0: `README.md` and `AGENTS.md` (the repository section and the rule for breaking changes); verify `bun scripts/user-text.ts`. For the versioning and roadmap pages, change only what a check forces and bring their lines in `docs-notes.md` up to date.
- [ ] 9.3 Add a test that `breakingMigrationProblems` at version `1.0.0` refuses a breaking changeset without a migration guide link and a `relkit migrate` rule, and accepts one with both; verify it runs in `bun run check`.
- [ ] 9.4 Add the major changeset for the fixed group by hand and the `1.0.0` changelog entry (what the version means, what moved to Core since `0.9.0`, every rename of 2.2 and removal of 9.1); verify `bun run changeset status` and that the CI gate's release rehearsal versions every package to `1.0.0`.
- [ ] 9.5 Update what names the three 1.0 changes: `TRACKED_CHANGES` of `scripts/openspec-progress/render.ts` so this change is listed after it is archived; verify `bun run progress`.
- [ ] 9.6 Add `scripts/release-gate.ts` to `bun run check` (D10): a major changeset of the fixed group is refused unless the gate record exists and its hash equals the hash of the source files of every published package at the head. Add tests: no record, package code changed after the record, and a valid record; verify the check fails on this branch until 10.3.

## 10. The release gate, proof and archive

- [ ] 10.1 Take the head of the branch as the candidate once phase 9 is done. On the quiet reference machine, take the container measurement at the candidate (three runs); verify the reload and memory budgets hold at 100 functions.
- [ ] 10.2 Dispatch the Core nightly and the creation canary on the branch at the candidate and verify both passed; verify the criteria table shows every criterion met and that `metrics.yml` passes with `strict`. A failure is fixed on the branch, and the gate starts again on the new head.
- [ ] 10.3 Commit the gate record alone: the candidate's commit, the links of the four runs, the measurement report and the hash of the published packages' source files; verify `scripts/release-gate.ts` passes, and that it fails again when a source file of a package is changed after the record.
- [ ] 10.4 Run `bun run prepush` and `bun scripts/ci-local.ts` on the commit; verify both pass.
- [ ] 10.5 Review the complete diff, verify every task above on the pull request, sync the specifications and archive the change. Tell the owner that merging this pull request publishes `1.0.0`: the version pull request merges by itself.

After the owner merges the version pull request, outside this change's boxes because the change is archived by then: check that every package is `1.0.0` on npm with `latest`, that a project created with `create-relkit` from npm passes check, test and build on Bun and Node, and that the versioning page shows the release date.
