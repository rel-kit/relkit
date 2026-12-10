# Tasks

> Starts after rel-kit/relkit#249 is merged and `0.14.0` is on npm, on a new branch from `main`. Split on 2026-12-10 from the change that held both releases (see "Split" in `design.md`); the first part is the archived change `stabilize-database`, whose `evidence/report.md`, `lead-decisions.md` and `final-gate.md` the tasks below cite.
> One session per section, run in order by the lead session, in the main checkout (no worktree). Section 1 runs first; sections 2 to 4 follow; section 5 runs last.
> **Verification runs once, at the end.** During a section a task runs only its own narrow check, once, on Bun: the type-check of the package it touched and the test file it wrote or changed. Where a task's text names a wider run, the session does the work, runs the narrow check, and adds the skipped verification as a line to `final-gate.md` of this change. Section 5 runs everything there once.
> **Nobody waits for the owner.** A decision a task gives to the owner is made by the lead session from the design and recorded in `lead-decisions.md` of this change for the owner to read later. A real blocker leaves its task open with one line of why.
> A test that is added for existing behaviour is first seen to fail when that behaviour is broken on purpose. Keep files at or under 250 lines and add one changeset per package touched. One heavy job at a time on the development machine.
> The docs site (`apps/docs`) is being rewritten in another session. No page is edited until the rewrite is merged; record every docs update in `docs-notes.md` in the commit that lands the code it describes. Until then the only edit allowed in `apps/docs` is one a repository check forces, as small as the check allows, listed under "Forced edits" in that file.
> Commit after each task, with its box checked in the same commit. Reserved for the owner: pushes, pull requests, merges, the version pull request and anything on npm.

## 1. The logistics trial on `0.14.0`

- [ ] 1.1 Upgrade the logistics application to `0.14.0` from npm: apply the seven renames, give one entity a tenant filter and an audit trail, write one of its reports with the query builder, and use it for a day. Record every problem; fix each in RelKit before section 2. Continue with section 2 after that and after the nightly and the creation canary passed on `0.14.0`.

## 2. The 1.0 wording and checks

- [x] 2.1 Remove every deprecated API, so none enters 1.0: the three behind a `RELKIT_DEPRECATED_*` code, the alias `z` of `relkit/schema` (`relkit migrate` already rewrites it to `s`), and the Inspector's `dropped` and `producerDropped`. Verify first with the list of task 1.5 of `stabilize-database` that each has been deprecated for at least one minor release, then that no `@deprecated` tag is left in a published package. Give each its old and new form in the changelog; keep its error page so an old code still resolves, and rewrite the samples that use it by hand; verify the affected suites.
- [ ] 2.2 Rewrite for a project at 1.0: `README.md` and `AGENTS.md` (the repository section and the rule for breaking changes); verify `bun scripts/user-text.ts`. For the versioning and roadmap pages, change only what a check forces and bring their lines in `docs-notes.md` up to date.
- [ ] 2.3 Add a test that `breakingMigrationProblems` at version `1.0.0` refuses a breaking changeset without a migration guide link and a `relkit migrate` rule, and accepts one with both; verify it runs in `bun run check`.
- [ ] 2.4 Add the major changeset for the fixed group by hand and the `1.0.0` changelog entry (what the version means, what moved to Core since `0.9.0`, every rename of the surface review of `stabilize-database` and every removal of 2.1); verify `bun run changeset status` and that the CI gate's release rehearsal versions every package to `1.0.0`.
- [ ] 2.5 Add `scripts/release-gate.ts` to `bun run check` (D10): a major changeset of the fixed group is refused unless the gate record exists and its hash equals the hash of the source files of every published package at the head. Add tests: no record, package code changed after the record, and a valid record; verify the check fails on this branch until 5.3.

## 3. Follow-ups of `stabilize-database`, before the gate

- [x] 3.1 Record the migration contract per database: a recorded migration folder for Postgres and for MySQL beside SQLite's `packages/relkit/tests/database/contract/fixtures/migrations`, and the contract test "unchanged entities produce no new migration" run on each, on Bun, Node 22 and Node 24 (the 3.3 row of the archive's `final-gate.md`).
- [x] 3.2 Add database tests of `RELKIT_DB_LOCK_CONFLICT` (a deadlock or a lock wait timeout) and `RELKIT_DB_CONNECTION_FAILED` to the driver capability scripts, at least on Postgres and MySQL, and the Postgres cases of `sql-errors.test.ts`; see each fail when its mapping in `database-failure.ts` is removed (the 4.3 row of the archive's `final-gate.md`).
- [x] 3.3 Refuse an undeclared `$` operator in `where` with a coded error (D14, lead decision 24 of `stabilize-database`): a `where`, a filter's `where`, a view's `reads` and a join condition with a `$` key outside `FieldOperators` fail before any statement, with the code in the diagnostics catalog. Add a test on each path, a changeset with `Before:` and `After:` code spans, and a line in `docs-notes.md`; verify the database suites.
- [x] 3.4 Fix the 9 tests that already failed at `b8213cbf7` (lead decision 38 of `stabilize-database`): the 8 of `bun run test:integration` (commerce layout pairs and their durable event, the `@relkit/langchain` exports the fixtures import, the upload limit status, the OpenAPI `info.description`, a layout alias) and the 1 of `bun run test:generator` (`add-platform-acceptance.test.ts`, `relkit add auth` on MySQL). Verify both suites pass before section 5.

## 4. Docs notes

- [ ] 4.1 Keep `docs-notes.md` current as sections 1 to 3 change names: each removal, rename and new code gets its line, and a line whose names changed is brought up to date, in the commit that lands the code.
- [ ] 4.2 After the docs rewrite is merged, apply every `ready` line of `docs-notes.md` to the rewritten pages and sync them with the code (names, examples, the per-database tables and the generated files); verify the docs build and its checks, and mark each line applied. If the rewrite has not merged when section 5 is ready, the owner decides whether the release waits (`design.md`, "Constraint").
- [ ] 4.3 Make the versioning page state the date `1.0.0` was released in place of the target date, as "Published 1.0 criteria" requires, taken from the release itself (such as the date of the `1.0.0` changelog entry) so that no page edit is needed after the version pull request merges; verify with a fixture entry.

## 5. The release gate, proof and archive

- [ ] 5.1 Take the head of the branch as the candidate once sections 1 to 3 are done. On the quiet reference machine, take the container measurement at the candidate (three runs); verify the reload and memory budgets hold at 100 functions.
- [ ] 5.2 Dispatch the Core nightly and the creation canary on the branch at the candidate and verify both passed; verify the criteria table shows every criterion met and that `metrics.yml` passes with `strict`. A failure is fixed on the branch, and the gate starts again on the new head.
- [ ] 5.3 Commit the gate record alone: the candidate's commit, the links of the four runs, the measurement report and the hash of the published packages' source files; verify `scripts/release-gate.ts` passes, and that it fails again when a source file of a package is changed after the record.
- [ ] 5.4 Run `bun run prepush` and `bun scripts/ci-local.ts` on the commit; verify both pass.
- [ ] 5.5 Review the complete diff, verify every task above on the pull request, sync the specifications and archive the change. Tell the owner that merging this pull request publishes `1.0.0`: the version pull request merges by itself.

After the owner merges the version pull request, outside this change's boxes because the change is archived by then: check that every package is `1.0.0` on npm with `latest`, and that a project created with `create-relkit` from npm passes check, test and build on Bun and Node.
