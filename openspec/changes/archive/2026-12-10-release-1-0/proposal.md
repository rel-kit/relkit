# Release RelKit 1.0

## Why

Every 1.0 criterion on the versioning page is met, and the change `stabilize-database` moved the last four database capabilities (filters, read replicas, views, and hooks with the audit trail) to Core in `0.14.0`. What is left is the release itself. The release check, the pages, the agent guide and one specification requirement still describe a project before 1.0, and the deprecated APIs are still there. `0.14.0` has not yet been used by a real application, and `stabilize-database` left three follow-ups open and 9 tests that already failed before it started.

The release cannot be undone: once the major changeset reaches `main`, the version pull request merges and publishes `1.0.0` by itself, and an npm version cannot be taken back. So the gate runs before that commit, and a check keeps the gate from going stale.

## What Changes

- **`0.14.0` is used before the promise starts.** The logistics application upgrades to `0.14.0` from npm and runs on it for a day; every problem found is fixed in RelKit before the 1.0 work.
- **The follow-ups of `stabilize-database` are closed.** A recorded migration contract per database, database tests of `RELKIT_DB_LOCK_CONFLICT` and `RELKIT_DB_CONNECTION_FAILED`, a coded error for an undeclared `$` operator in `where`, and the 9 tests that failed at `b8213cbf7` fixed before the gate.
- **Every deprecated API is removed.** Those behind `RELKIT_DEPRECATED_APP_PACKAGE`, `RELKIT_DEPRECATED_TASK_LOGGING` and `RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS`, the alias `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`.
- **The words describe a project at 1.0.** `README.md`, `AGENTS.md`, the versioning page and the roadmap; the release check applies its 1.0 rule from then on.
- **A gate for the release.** Every criterion met on the page, a green nightly and creation canary, and a valid measurement from the reference machine, all at a candidate commit, recorded in a gate record that `bun run check` compares with the packages' source.
- **RelKit `1.0.0` is released.** One major changeset over the fixed group and a changelog entry.
- **The docs updates of both changes are written into the rewritten docs site.** They are recorded in `docs-notes.md` until the rewrite merges.

**BREAKING**: `1.0.0` removes every deprecated API listed above, and an undeclared `$` operator in `where` becomes a coded error. Each changeset shows the old and the new form.

## Capabilities

### Modified Capabilities

- `release-stability`: the feature freeze and the rule for breaking releases before 1.0 end; the versioning page states the release date instead of a target; the gate for the 1.0 release and its record become requirements.

## Impact

- Packages: every published package takes the version `1.0.0`; `@relkit/app` is not published at `1.0.0` (lead decision 7 of `stabilize-database`); `relkit` (the removed aliases and options, the `where` operator check); `@relkit/inspector` (`dropped` and `producerDropped`).
- Scripts: `scripts/release-gate.ts` joins `bun run check`; `scripts/breaking-migrations.ts` gets a test of its 1.0 rule.
- Documentation: `README.md`, `AGENTS.md`, `CHANGELOG.md`; the docs site through `docs-notes.md`, after its rewrite merges.
- Outside the repository: the logistics application, upgraded to `0.14.0` from npm.
- Release: one version pull request, `1.0.0`.
