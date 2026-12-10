# Design

## Context

`stabilize-database` (archived 2026-12-10) moved filters, read replicas, views, and hooks with the audit trail to Core, kept MikroORM inside, added a query builder RelKit owns, and proved the move on the three runtimes and the four databases. Its pull request rel-kit/relkit#249 releases `0.14.0`. This change is the rest of what was one change before the split below: the trial of `0.14.0`, the 1.0 wording and removals, the gate and `1.0.0`. Its design records, evidence and lead decisions stay in the archive of `stabilize-database`; this design names them where a task needs them.

Facts that shape this change:

- `scripts/breaking-migrations.ts` reads the version of the `relkit` package: below 1 a breaking changeset needs `Before:` and `After:` code spans; from 1 it needs a migration guide link and a `relkit migrate` rule. The switch happens by itself when the version becomes `1.0.0`.
- Every package is in one fixed Changesets group, and automatic changesets are patch only. A major bump needs a changeset written by hand.
- On 2026-12-08 the criteria page showed 8 of 9 met on `main`. The ninth, creation on the latest Bun, passed in the canary run of that day, and pull request rel-kit/relkit#246 carries the refreshed page.
- The deprecated APIs, with the version since when each is deprecated, are listed in `evidence/report.md` of `stabilize-database` (its task 1.5). Removing `RELKIT_DEPRECATED_APP_PACKAGE` means removing the package `@relkit/app` (lead decision 7 there).

## Goals and non-goals

Goals:

- RelKit `1.0.0` is published with every criterion met and the pages, checks and specifications describing a project at 1.0.
- `0.14.0` ran in a real application before the promise starts, and the follow-ups `stabilize-database` left open are closed.

Non-goals:

- Any API change beyond the removals of D9, the `where` operator check and what the logistics trial finds broken.
- The other Labs rows: the Inngest and Trigger.dev job adapters, and Sentry and OTLP telemetry.

## Constraint: the docs site is not edited

Decided by the owner on 2026-12-08 (decision 14). The docs site (`apps/docs`) is being rewritten in another session, so no page is edited until the rewrite is merged. Wherever this design says a page "says" or "states" something, the change records that sentence in `docs-notes.md`, and after the rewrite merges every line there is applied to the rewritten pages and synced with the code. Until then, the one exception is an edit a repository check forces, kept as small as the check allows and listed under "Forced edits" in the same file. `README.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/dependencies.md` and the decision records are outside the docs site and are edited as planned.

A specification requirement that names a page is met when the rewritten docs carry the line. If the rewrite has not merged when `1.0.0` is ready, the owner decides whether the release waits for it.

## Decisions

### D9: What changes at 1.0

- **The version.** One changeset written by hand bumps the fixed group by a major. `bun run version:packages` then gives every package `1.0.0`.
- **The release check.** `scripts/breaking-migrations.ts` applies its 1.0 rule once the version is `1.0.0`. A test proves it with a fixture changeset at version `1.0.0` before the release, so the first breaking change after 1.0 is not what finds a defect.
- **The words.** `README.md` ("RelKit is pre-1.0"), `AGENTS.md` ("experimental until Core reaches 1.0", and the rule for breaking changes before 1.0), the versioning page ("RelKit is not at 1.0 yet", the target date) and the roadmap ("What RelKit will not do before 1.0") are rewritten for a project at 1.0. The criteria table stays on the versioning page as the record of what was measured.
- **The specification.** "Feature freeze until 1.0" ends. After 1.0 a new feature area starts in Labs, which "Core tier assignment" already says.
- **The changelog.** A `1.0.0` entry that says what the version means, lists what moved to Core since `0.9.0`, and lists every rename of the surface review of `stabilize-database` and every removal, with its old and new form.

### D10: The gate for the release

`ci.yml` opens the version pull request, merges it automatically when its checks pass, and publishes from the merge. So once the major changeset is on `main`, `1.0.0` is published without another decision, on a commit that no nightly has run on, and an npm version cannot be taken back. The gate therefore applies to the commit before the major changeset, the candidate:

1. The candidate is the head of this change's branch when its code is finished: the wording, the removals, the checks and the major changeset, without the gate record.
2. On the candidate: the criteria table shows every criterion met; the Core nightly and the creation canary, dispatched on that branch, passed; a valid container measurement from the quiet reference machine holds the reload and memory budgets at 100 functions; the launch checklist passes in strict mode (`metrics.yml` with `strict`).
3. One more commit adds only the gate record: the candidate's commit, the links of the four runs, the measurement report and a hash of the source files of every published package at the candidate.
4. `scripts/release-gate.ts`, part of `bun run check`, refuses a major changeset of the fixed group unless the gate record exists and its hash equals the hash of the same files at the head. A hash is used, not the commit, because the pull request is squashed. A commit that changes package code after the gate passed fails the check on the pull request and on `main`, so the gate cannot go stale and the version pull request cannot merge without it.

A merge of an unfinished change would publish its changesets as `0.15.0`, so this change is one pull request.

The release guide says the nightly and the reference measurement do not block an ordinary release. For `1.0.0` they do, because the versioning page states them as criteria.

### D11: Two releases

Decided by the owner on 2026-12-08: `0.14.0` with the move and any rename (`stabilize-database`), then `1.0.0` with the wording, the removed deprecations and no other API change beyond the fixes this change lists. The capabilities then run in the nightly, the canary and real installs as Core before the promise starts. It costs one extra version pull request.

### D14: An undeclared `$` operator is refused

Lead decision 24 of `stabilize-database` kept the `where` syntax and refused no operator at run time: the contract is the declared list of `FieldOperators`, and an undeclared operator does not type-check but still reaches MikroORM from untyped code. Its recommendation was to refuse an undeclared `$` operator with a coded error once the full suites can run. This change does it before 1.0, because after 1.0 the refusal would be a breaking change of Core: a `where`, a filter's `where`, a view's `reads` or a join condition with a `$` key outside `FieldOperators` fails before any statement with a `RELKIT_DB_*` code in the diagnostics catalog. The changeset shows the old and the new form.

## Split

The one change that held both releases was split on 2026-12-10 so that its first part could be archived before rel-kit/relkit#249 merges, as the owner asked. What the split settled:

- **Names.** The first change is `stabilize-database`, renamed from the old folder with `git mv` so its history follows it (its `tasks.md` names the old folder), and archived on the branch `feat/stabilize-database-and-release-1-0`. This change is `release-1-0`. The branch keeps its name: it is the open pull request's.
- **What stayed in `stabilize-database`.** Tasks 1.1 to 8.4, all checked; 8.4 was checked on 2026-12-10, when the dispatched nightly and the pull request were green. Its records stay with it: `surface-review.md`, `lead-decisions.md`, `final-gate.md` and `evidence/`. Its design keeps D1 to D8, D12 and D13 under their numbers, because code comments, the records and the ADR cite them; D9 to D11 left a one-line pointer here. Its owner decisions keep their numbers too; decisions 5, 7 and 14 are 1.0-only and say "Moved to `release-1-0`".
- **Specifications.** `stabilize-database` keeps the MODIFIED "Core tier assignment" of `release-stability`, with its scenario "The database capabilities are Core" read after `0.14.0` instead of at 1.0, and the deltas of `database-module`, `entity-views-filters-audit`, `read-replicas` and `workspace-foundation`. This change takes the 1.0 parts of `release-stability`: the MODIFIED "Published 1.0 criteria", the REMOVED "Feature freeze until 1.0" and "Breaking releases before 1.0", and the ADDED "The 1.0 release has a gate" and "The gate record is checked", unchanged.
- **Decisions.** D9, D10 and D11 moved here with their numbers, so a reference to them in the archive still finds them. D10's "phases 9 and 10 stay in one pull request" became "this change is one pull request". The owner's decisions that only concern 1.0 (5, 7 and 14) are restated below under their numbers; 1 and 2 are restated because the gate uses them.
- **Tasks.** Renumbered from 1: the logistics trial (was 8.5) is 1.1; phase 9 is section 2, without 9.5 (listing the changes in `TRACKED_CHANGES` was done in the split, for both changes); the follow-ups are section 3; the docs are section 4; phase 10 is section 5. The archive's `final-gate.md` names tasks 1.1, 3.1, 3.2 and 3.4 of this change.
- **Follow-ups taken in.** The migration contract per database (the 3.3 row of the archive's `final-gate.md`), the database tests of `RELKIT_DB_LOCK_CONFLICT` and `RELKIT_DB_CONNECTION_FAILED` (its 4.3 row), lead decision 24's suggestion (D14) and the 9 tests of lead decision 38 (8 of `test:integration`, 1 of `test:generator`). The last is a task to finish before the gate, not left to another change as decision 38 had it, because the gate's nightly and `prepush` must pass and the owner asked for it.
- **Docs.** `docs-notes.md` moved here whole, with its "Forced edits" table. Its top states the rule of the rewrite. Tasks 6.2 and 6.4 of `stabilize-database` (both done, both about the notes) were dropped there instead of copied here: their result is the file itself. Every other docs task and mention was taken out of the proposal, design and tasks of `stabilize-database`, which keep one line pointing at `release-1-0/docs-notes.md`. Its records (`final-gate.md`, `lead-decisions.md`, `evidence/`) are left as written, except that their mentions of `docs-notes.md` now name `release-1-0/docs-notes.md`, so they still resolve.
- **References.** Every mention of the old change name outside `openspec/changes/archive` now names `stabilize-database` (the decision record, two scripts, the Core runtime workflow); commit history and the branch name are left alone.

## Risks

- **`1.0.0` is published from a commit the gate never saw.** → The gate runs on the candidate, and the check refuses a major changeset when package code changed after it (D10).
- **The 1.0 release finds a defect in the release tooling at a major bump.** → The CI gate's release rehearsal runs the real versioning command on the pull request, and task 2.3 tests the check that changes behaviour.
- **The logistics trial finds a problem in a name.** → It is fixed before section 2 starts; a rename is still a breaking change before 1.0, with its `Before:` and `After:`.
- **The docs rewrite is not merged when the gate passes.** → The owner decides whether the release waits for it (the constraint above).
- **Refusing an undeclared `$` operator breaks untyped callers.** → It lands before 1.0 with a changeset, and the full suites run in the gate.

## Decisions by the owner (2026-12-08), restated

1. **The reference machine is the Apple M1 Pro with 10 cores.**
2. **The memory budget is 260 MiB.** `relkit check` may add at most 260 MiB to the peak memory of the project's own `tsc` at 100 functions, judged on the median of three runs.
5. **Every deprecated API is removed in `1.0.0`.** The three behind a `RELKIT_DEPRECATED_*` code, the alias `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`, each with its old and new form in the changelog. After 1.0 a removal waits for 2.0, so none is carried in.
7. **The date.** 1.0 ships when the gate of D10 passes, not in the first quarter of 2027. The owner's words: "the estimation is wrong, in this AI era, work is done faster". The versioning page states the release date and drops the target.
14. **The docs site is not edited until its rewrite merges.** Every docs update is recorded in `docs-notes.md` (see "Constraint").

## Open questions

None.
