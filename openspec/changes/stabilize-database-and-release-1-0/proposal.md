# Move the database capabilities to Core and release 1.0

## Why

Every 1.0 criterion on the versioning page is met, so nothing technical blocks `1.0.0`. Four capabilities of the database module are still Labs: filters, read replicas, views, and entity hooks with the audit trail. They are the parts of `relkit/database` an application reaches for once it has tenants, reporting or more than one database server. If 1.0 ships now, the stability promise covers `findMany` and does not cover the tenant filter that decides which rows `findMany` returns.

They are Labs for reasons of time, and MikroORM is not one of them: filters, virtual entities, views and read connections are stable MikroORM features. The four capabilities were built on 2026-12-07, in the last phase of `replace-drizzle-with-mikroorm`, and that change promoted nothing. Moving them takes more than removing the tags, because five things are not in place.

- **CI runs none of their Tier 1 proofs.** The conformance scripts (`packages/relkit/tests/database/conformance/labs-conformance.ts`, and `labs-conformance.ts` and `replica-conformance.ts` of the Postgres, MySQL and MongoDB packages) and `tests/integration/database-replicas.test.ts` run only on a developer's machine. No job starts a primary and replica pair. Core requires tests on Bun, Node 22 and Node 24 that a nightly run executes, and the coverage check fails a Core row without them.
- **The owner never reviewed the surface.** Every name was decided in one day by the lead under delegation: the options `filters`, `hooks`, `audit`, `replicas`, `replicaWaitMs`, `database` and `consistency`, `defineView` and its three kinds, `withFilters`, two error codes and three span attributes. From 1.0 a rename costs a deprecation window and a `relkit migrate` rule.
- **Three formats are stored or sent and have no stated compatibility rule.** The causal token (`v1.` in the `relkit-causal-token` header and the `relkit_causal` cookie) travels between a server and clients of other versions. The `audit_records` table holds rows an application keeps for years. Neither is in a specification.
- **Not every capability is proven on every database.** The database module is Core on SQLite, Postgres, MySQL and MongoDB. Views, hooks and the audit trail have their Tier 1 proof on Postgres and SQLite only. What each capability does on MySQL and on MongoDB is partly untested and partly unstated.
- **No repository sample uses them, and no policy covers MikroORM.** No example or template declares a filter, a view, a hook, an audited entity or a replica, so nothing exercises them beside jobs, events and auth. `docs/dependencies.md` does not say who moves the MikroORM pin (`7.2.13`) or what a MikroORM major means for a RelKit release.

Releasing 1.0 is also more than a version number. The release check, the pages, the agent guide and one specification requirement still describe a project before 1.0.

## What Changes

- **The surface of the four capabilities is reviewed before it is frozen.** `surface-review.md` lists every public name with its verdict, and the owner approved it: seven names change and the rest are kept. The changes ship in `0.14.0` as the last breaking changes before 1.0, each with its old and new form in the changelog.
- **The stored and sent formats get a rule.** The causal token keeps version 1, and a server treats a version it does not know as no token. A release that changes the columns of the audit table says so, and the application's next generated migration carries the change.
- **Each capability is tested on every database that offers it.** A capability a database cannot offer is a type error there and the guide says so. Nothing is silently skipped.
- **The proofs run in CI on Bun, Node 22 and Node 24.** The conformance scripts join the Core runtime workflow, which pull requests and the nightly run share. A new job starts a primary and replica pair for Postgres, MySQL and MongoDB and runs the lag tests.
- **The commerce example uses them.** A tenant filter, an audited entity with a hook, and a view, covered by its tests.
- **The dependency policy covers MikroORM.** Who moves the pin, in which kind of release, and what a MikroORM major means.
- **MikroORM never reaches an application through Core.** A new MikroORM version, a major included, is RelKit's work: it arrives in an ordinary RelKit release and no Core API changes. Core's types name no MikroORM type, migration files extend a class RelKit owns, and database errors carry RelKit codes. `relkit/database/advanced`, which exported MikroORM's own API, is removed.
- **A query builder RelKit owns.** `relkit/database` gains a small query builder for what the repositories cannot do: joins, grouping and aggregates. Its names, its types and the object it returns are RelKit's, and each method forwards to MikroORM inside. When MikroORM changes, RelKit changes the forwarding and the export stays as it is. Enabled filters apply to it.
- **The audit record names the row.** It gains the primary key of the row it describes.
- **The causal token is signed.** A token the server did not issue is ignored.
- **The move.** Database filters, read replicas, database views, and entity hooks with the audit trail become Core.
- **Two releases.** `0.14.0` carries the move, so the capabilities run as Core before the promise starts.
- **RelKit `1.0.0` is released.** One major changeset over the fixed group, a changelog entry, the removal of every deprecated API, and the wording of the README, the agent guide, the versioning page and the roadmap. The release check applies its 1.0 rule from then on. The release needs every criterion met on the page, a green nightly and creation canary, and a valid measurement from the reference machine at the release commit.

**BREAKING**: `1.0.0` removes every deprecated API: those behind `RELKIT_DEPRECATED_APP_PACKAGE`, `RELKIT_DEPRECATED_TASK_LOGGING` and `RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS`, the alias `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`. `0.14.0` is breaking for Labs APIs only: the removal of `relkit/database/advanced`, any name the surface review renames or removes, the signed causal token (a token of `0.13` is ignored), and a migration file that used a member of MikroORM's `Migration` that RelKit's does not keep. Each changeset lists the old and the new form.

## Capabilities

### Modified Capabilities

- `read-replicas`: replicas and read functions are Core; read-your-writes by causal token, its signature and version rule, and the tests on a real replica pair become requirements.
- `entity-views-filters-audit`: the four capabilities are Core; the requirement that they are Labs is removed; the fail-closed rule of filters, the durable audit record with the row's key and the per-database offer become requirements.
- `database-module`: Core exposes no MikroORM type, class or error, and a check enforces it; a query builder RelKit owns is Core; `relkit/database/advanced` is removed.
- `release-stability`: the four capabilities join the Core tier; the feature freeze ends with 1.0; the page states the release instead of a target date; the gate for the 1.0 release is a requirement.
- `workspace-foundation`: the dependency policy covers MikroORM, whose versions, majors included, move in any RelKit release without a change to Core.

## Impact

- Packages: `relkit` (the `database` and `functions` areas, their tags, the new query builder), `@relkit/postgres`, `@relkit/mysql`, `@relkit/mongodb` (the replica options and their tags), `@relkit/client` (the causal token), `@relkit/testing` if a conformance helper moves there. Every published package takes the version `1.0.0`.
- CI: `core-runtimes.yml` (the conformance scripts and the replica job), the coverage table and the path scopes of `scripts/ci-scope-table.ts`.
- Samples: `examples/commerce` gains a filter, a view, a hook and an audited entity, with a migration added to its history.
- Documentation: the docs site is being rewritten in another session, so this change edits no page there and records every docs update in `docs-notes.md`. It edits `docs/dependencies.md`, `README.md`, `AGENTS.md` and `CHANGELOG.md`.
- Tests that state today's tiers: `tests/unit/maturity.test.ts`, `tests/unit/maturity-database-labs.test.ts` and `apps/docs/browser/labs.spec.ts`.
- Release: two version pull requests, `0.14.0` and then `1.0.0`.
