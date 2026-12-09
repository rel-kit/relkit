# Design

## Context

`replace-drizzle-with-mikroorm` (archived 2026-12-07) put `relkit/database` on MikroORM and made it Core on SQLite, Postgres, MySQL and MongoDB. Its last phase added four capabilities as Labs and promoted none of them. Its design records why: "Before a move, the Labs conformance scripts need a nightly job; today they run locally only."

What exists today:

| Capability | Public surface | Tier 1 proof today | Guide |
| --- | --- | --- | --- |
| Database filters | `filters` on an entity (`where`, `default`), `database.withFilters(...)`, `filters` on a read, `RELKIT_DB_FILTER_PARAMS` | `packages/relkit/tests/database/conformance/labs-conformance.ts` on SQLite, by hand on Bun, Node 22 and Node 24 | `modules/database/filters` |
| Read replicas | `replicas` and `replicaWaitMs` on a `postgres()`, `mysql()` or `mongo()` entry; `databaseAccess: "read" \| "write"` (`database` before task 2.2) and `consistency: "causal" \| "eventual"` on a function; the `relkit-causal-token` header and the `relkit_causal` cookie; `relkit.database.target` | `replica-conformance.ts` of the three driver packages and `tests/integration/database-replicas.test.ts`, by hand with `RELKIT_TEST_DOCKER=1` | `modules/database/read-replicas` |
| Database views | `defineView(name, fields, { query, view, reads })`, the kinds `virtual`, `view` and `materialized`, `refresh` | `integrations/packages/postgres/tests/conformance/labs-conformance.ts` and the SQLite tests, by hand | `modules/database/views` |
| `relkit/database/advanced` | `entityManager(database)`, which returns MikroORM's `SqlEntityManager` of the invocation's session, and `orm`, a namespace that re-exports all of `@mikro-orm/core` plus `QueryBuilder` and `SqlEntityManager` of `@mikro-orm/sql` | A unit test of `entityManager`; nothing on the three runtimes | A section of `modules/database/models`, no guide of its own |
| Entity hooks and audit trail | `hooks` on an entity (`beforeInsert` and the other seven), `audit: true`, the entity `AuditRecord` on the table `audit_records`, `RELKIT_DB_HOOK_FAILED`, `relkit.database.hook` and `relkit.database.entity` | The Postgres `labs-conformance.ts` and the SQLite tests with spans, by hand | `modules/database/hooks-and-audit` |

Facts that shape this change:

- `scripts/maturity-features.ts` lists the four as Labs rows with no package of their own, and `LABS_SOURCES_BY_FEATURE` names the files of each. A file is exempt from the Core `@experimental` check only while one of its features is Labs. `define-entity.types.ts` is shared by filters and by hooks with the audit trail.
- Moving a row to Core fails `bun scripts/maturity.ts` until its tags and its badge are gone, and fails `bun scripts/maturity-coverage.ts` until the row has tests that a nightly workflow runs on Bun, Node 22 and Node 24. `tests/unit/maturity-database-labs.test.ts` proves both for each row.
- `core-runtimes.yml` is the workflow pull requests and `core-nightly.yml` share. It has no job that starts a replica pair.
- No example or template source declares a filter, a view, a hook, an audited entity or a replica.
- `@mikro-orm/*` is pinned to `7.2.13` in the root catalog. `docs/dependencies.md` does not mention it.
- `scripts/breaking-migrations.ts` reads the version of the `relkit` package: below 1 a breaking changeset needs `Before:` and `After:` code spans; from 1 it needs a migration guide link and a `relkit migrate` rule. The switch happens by itself when the version becomes `1.0.0`.
- Every package is in one fixed Changesets group, and automatic changesets are patch only. A major bump needs a changeset written by hand.
- On 2026-12-08 the criteria page shows 8 of 9 met on `main`. The ninth, creation on the latest Bun, passed in the canary run of that day, and pull request rel-kit/relkit#246 carries the refreshed page.

## Goals and non-goals

Goals:

- The four capabilities are Core, with a surface the owner approved, tests on every Tier 1 runtime in CI, and a stated rule for what is stored or sent.
- RelKit `1.0.0` is published with every criterion met and the pages, checks and specifications describing a project at 1.0.

Non-goals:

- New database capabilities, with one exception the owner decided: the query builder of D13. Nothing is added to the four except what the review or a failing test requires.
- The other Labs rows: the Inngest and Trigger.dev job adapters, and Sentry and OTLP telemetry.
- One bar per statement in the trace waterfall. It was open question 1 of `replace-drizzle-with-mikroorm` and is not part of a stability promise.
- A hosted test of replicas at a cloud provider. The pairs run in Docker.

## Constraint: the docs site is not edited

Decided by the owner on 2026-12-08 (decision 14). The docs site (`apps/docs`) is being rewritten in another session, so this change writes no page, prose or example there. Wherever this design says a guide "says" or "states" something, the change records that sentence in `docs-notes.md`, and the new docs take it from there. The one exception is an edit a repository check forces, such as a renamed option in an example that is type-checked or the Labs flag of a guide whose feature moves to Core; it is kept as small as the check allows and listed in the same file. `README.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/dependencies.md` and the decision records are outside the docs site and are edited as planned.

A specification requirement that names a guide is met when the new docs carry the line. If the rewrite has not merged when `1.0.0` is ready, the owner decides whether the release waits for it.

## Decisions

### D1: What Core promises for each capability

Core covers what the guides and the specifications state, and nothing MikroORM does beneath them.

- **Filters.** The option names, that an enabled filter applies to every read, count, page, relation load, `update` and `delete` of the entity, that a callback filter without params fails closed with `RELKIT_DB_FILTER_PARAMS` before any statement, and what is not filtered: inserts, the insert and key match of `upsert`, and `database.query`.
- **Read replicas.** The option names, that a read function rejects writes in types and at run time, the routing rule (a replica serves a read only when it has replayed past the caller's token; otherwise the primary does), the bounded wait, the token's header and cookie names, and the `target` attribute with its reason.
- **Views.** `defineView`, the three kinds, read-only repositories, `refresh` on a materialized view, and that migrations create and change a stored view.
- **Hooks and audit.** The eight hook names, that a hook observes and may throw and does not change data, that the write, its hooks and its audit record succeed or fail together, `RELKIT_DB_HOOK_FAILED`, and that an audit record holds the actor, the entity, the action, the row's primary key and field names, and no other value.

Core does not cover which SQL MikroORM generates, the internal route names beyond those in the guide, or timing.

**No path around them.** `relkit/database/advanced` handed out MikroORM's entity manager, where hooks and the audit trail do not run and filters were untested. It is removed (D12), so that hole closes with it. What stays outside a filter, a hook and the audit trail is what the guides already name: `database.query` and the bulk methods. The query builder of D13 applies filters and is read-only.

### D2: The surface is reviewed before the tags are removed

Task 2.1 lists every public name of the four capabilities, with where an application writes it. The owner gives each a verdict: keep, rename or remove. The review asks three things of each name: does it read correctly beside the Core names of `relkit/database`, does it leave room for the next value (for example a third `consistency`), and would a newcomer guess it.

A rename ships in this change. It is a breaking change of a Labs API before 1.0, so it needs no deprecation window and no migration rule: its changeset shows `Before:` and `After:` code spans, and the samples are rewritten by hand.

- **Alternative:** freeze the names as they are. Rejected: they were chosen in one day under delegation, and after 1.0 a rename costs a deprecation window and a migration rule.

### D3: What is stored or sent keeps a version

- **The causal token.** Today it is `v1.` and base64url JSON, unsigned. Anyone can send a position far ahead of the primary; no replica ever reaches it, so each of that caller's reads waits `replicaWaitMs` and then runs on the primary. That sends read load to the server replicas exist to relieve. The format at 1.0 is `v1.<payload>.<signature>`, an HMAC-SHA256 over the payload with a key of the application. A server accepts the current key and the previous one, so a key can be rotated. A token with a bad signature, an unknown version or a payload that cannot be parsed is treated as no token: the read follows the rule for a caller without one, a replica. Sending it to the primary instead would hand a forger the same lever with less effort. A later format is a new prefix that servers accept beside `v1` for at least one minor release, so a client and a server of neighbouring versions keep read-your-writes. With replicas declared and no key, a production start fails with a coded error, because servers that do not share a key drop each other's tokens and reads go stale; development uses a key of the process. The header name `relkit-causal-token`, the cookie name `relkit_causal` and the variable `RELKIT_CAUSAL_SECRET` are part of the promise.
- **The audit table.** The audit table (`audit_records` today) and its columns are application data. RelKit ships no migrations: the table is an entity RelKit adds to the service, and the application's own `relkit` migration command writes the migration that creates or changes it. So a release that changes the entity states the change in its changelog, the next generated migration of the application carries it, and a release never drops a column that holds data without a major version. Task 2.4 adds a test that reads rows written by `0.13.1`.
- **The audit record names the row.** Today a record holds the entity, the action, the field names and the actor, and by design not the row's key, so it answers "someone updated an Order" and not "who changed order 123". It gains `key`, the primary key of the row as JSON. The primary key is the one value a record holds; when a write is addressed by another unique key, such as an email, the record still holds the primary key and not that value. The column is nullable, so records of `0.13.1` stay readable. The table is renamed `relkit_audit_records` (decision 8), so it cannot meet an application's own `audit_records`.
- **Error codes and span attributes** are covered by the existing rule for `RELKIT_*` codes. The three span attributes of the table above join the documented telemetry names.

### D4: Each capability is tested on every database that offers it

The database module is Core on four databases, so a Core capability is either tested on a database or not offered there. Task 1.4 ran every cell on Bun on 2026-12-08; `evidence/report.md` holds the runs and the errors.

| Capability | SQLite | Postgres | MySQL | MongoDB |
| --- | --- | --- | --- | --- |
| Filters | offered: passes | offered: passes | offered: passes | offered: passes |
| Read replicas | type error (no replicas) | offered: passes | offered: passes, needs `gtid_mode=ON` | offered: passes, one secondary per URL |
| Views | `virtual`, `view`: pass. `materialized`: refused at start (`RELKIT_DB_VIEW_DIALECT`) | all three kinds: pass | `virtual`, `view`: pass. `materialized`: refused at start (`RELKIT_DB_VIEW_DIALECT`) | refused, any kind: a type error beside an ObjectId entity, and at start (`RELKIT_DB_VIEW_DIALECT`) |
| Hooks and audit | offered: passes on Bun's and Node's driver | offered: passes | offered: passes | offered: passes |
| Query builder (D13) | offered | offered | offered | type error (MikroORM has none) |

No offered cell failed, and phase 4 ran every cell on Bun with a script of its database (`evidence/report.md`). Five cells are not offered; task 4.2 refuses each of them (below). Before phase 4 none was refused: a materialized view on SQLite or MySQL fails in `migrations.create` with MikroORM's "Not supported by given driver", and a view on a `mongo()` entry fails with an error about its key, or, for `view: true`, creates nothing and reads an empty collection without an error. `defineView` takes SQL text, which MongoDB does not run, so no kind can be offered there (`lead-decisions.md`, decision 5). Each of the five is now refused with `RELKIT_DB_VIEW_DIALECT` when the service opens, which `openMigrations` does too, so no migration is written for it. A view in a `defineDatabase` beside an entity with an ObjectId key is also a type error. The types cannot tell SQLite or MySQL from Postgres, because the entry is chosen in `defineApp`, so a materialized view there is refused at start only (`lead-decisions.md`, decision 29).

**The move waits for the table.** Phase 7 starts only when every cell is one of two things: tested in CI on Bun, Node 22 and Node 24, or refused with a type or start error that has its own test. No cell stays "to be decided"; the MongoDB views cell is decided from the result of 1.4 and recorded in `lead-decisions.md`. The coverage table names a test for each database a row is offered on, so the coverage check fails when one database loses its test, not only when the row loses all of them.

- **Alternative:** promise the capabilities on Postgres only. Rejected: the module's own row promises four databases, and a reader would not expect a Core option to be silently ignored on one of them.

### D5: The proofs run in the Core runtime workflow

`core-runtimes.yml` gains two things, on Bun, Node 22 and Node 24:

1. **The capability conformance.** The SQLite script of `relkit` and the driver scripts of Postgres, MySQL and MongoDB run in the legs that already start those databases.
2. **A replica job.** It starts a Postgres primary with a streaming replica, a MySQL source with a replica (`gtid_mode=ON`) and a MongoDB replica set with a secondary, then runs the three `replica-conformance.ts` scripts and `tests/integration/database-replicas.test.ts`. The lag tests pause replay on the replica, so they need no timing assumptions.

Pull requests run them when the changed paths touch the database area (`scripts/ci-scope-table.ts`); the nightly run always does. Each leg stays under eight minutes or the job is split by database. A test that stops a container sets a long `afterEach` limit (120 seconds): Bun's default of 5 seconds failed CI twice in `replace-drizzle-with-mikroorm`.

The four rows get entries in `scripts/maturity-coverage-table.ts` that name these tests, so the coverage check enforces them from then on.

- **Alternative:** nightly only. Rejected: a pull request that breaks replica routing would merge and be found the next day, after a release.

### D6: The commerce example uses the capabilities

`examples/commerce` is the cross-feature acceptance application. It gains a tenant filter on one entity, an audited entity with a hook, and a view over orders, each covered by its tests. A replica is not added to the example, because the example runs without Docker pairs; the integration fixture covers it. The example keeps its data and its applied migration history: the new table and view arrive in a new migration.

### D7: The dependency policy covers MikroORM

`docs/dependencies.md` gains a section:

- RelKit pins one exact MikroORM version in the root catalog. An application never names MikroORM, so the pin is RelKit's to move.
- A MikroORM patch or minor moves in a RelKit patch or minor, after the database suites and the capability conformance pass on the three runtimes and the four databases.
- A MikroORM major moves the same way, in any RelKit release, because nothing of MikroORM reaches an application (D12). It needs the same suites, the contract tests of D12, and a changelog line.

### D8: The move is one pull request

The four rows change in `scripts/maturity-features.ts`, their entries leave `LABS_SOURCES_BY_FEATURE`, the `@experimental` tags and the Labs notes in TSDoc go, the four guides lose their badge, the generated maturity and roadmap tables are rebuilt, and the tests that state the tiers are updated. The entry of `relkit/database/advanced` leaves with the module (D12).

### D9: What changes at 1.0

- **The version.** One changeset written by hand bumps the fixed group by a major. `bun run version:packages` then gives every package `1.0.0`.
- **The release check.** `scripts/breaking-migrations.ts` applies its 1.0 rule once the version is `1.0.0`. Task 9.3 proves it with a fixture changeset at version `1.0.0` before the release, so the first breaking change after 1.0 is not what finds a defect.
- **The words.** `README.md` ("RelKit is pre-1.0"), `AGENTS.md` ("experimental until Core reaches 1.0", and the rule for breaking changes before 1.0), the versioning page ("RelKit is not at 1.0 yet", the target date) and the roadmap ("What RelKit will not do before 1.0") are rewritten for a project at 1.0. The criteria table stays on the versioning page as the record of what was measured.
- **The specification.** "Feature freeze until 1.0" ends. After 1.0 a new feature area starts in Labs, which "Core tier assignment" already says.
- **The changelog.** A `1.0.0` entry that says what the version means, lists what moved to Core since `0.9.0`, and lists any rename of D2 with its old and new form.

### D10: The gate for the release

`ci.yml` opens the version pull request, merges it automatically when its checks pass, and publishes from the merge. So once the major changeset is on `main`, `1.0.0` is published without another decision, on a commit that no nightly has run on, and an npm version cannot be taken back. The gate therefore applies to the commit before the major changeset, the candidate:

1. The candidate is the head of the second pull request's branch when its code is finished: the wording, the removals, the checks and the major changeset, without the gate record.
2. On the candidate: the criteria table shows every criterion met; the Core nightly and the creation canary, dispatched on that branch, passed; a valid container measurement from the quiet reference machine holds the reload and memory budgets at 100 functions; the launch checklist passes in strict mode (`metrics.yml` with `strict`).
3. One more commit adds only the gate record: the candidate's commit, the links of the four runs, the measurement report and a hash of the source files of every published package at the candidate.
4. `scripts/release-gate.ts`, part of `bun run check`, refuses a major changeset of the fixed group unless the gate record exists and its hash equals the hash of the same files at the head. A hash is used, not the commit, because the pull request is squashed. A commit that changes package code after the gate passed fails the check on the pull request and on `main`, so the gate cannot go stale and the version pull request cannot merge without it.

A merge of an unfinished phase 9 would publish its changesets as `0.15.0`, so phases 9 and 10 stay in one pull request.

The release guide says the nightly and the reference measurement do not block an ordinary release. For `1.0.0` they do, because the versioning page states them as criteria.

### D11: Two releases

Decided by the owner on 2026-12-08: `0.14.0` with the move and any rename, then `1.0.0` with the wording, the removed deprecations and no other API change. The capabilities then run in the nightly, the canary and real installs as Core before the promise starts. It costs one extra version pull request. Phases 1 to 8 merge and release first; phases 9 and 10 follow in a second pull request of the same change.

### D12: MikroORM never reaches an application through Core

Decided by the owner on 2026-12-08 (decision 4). A developer who uses Core upgrades RelKit and never reads a MikroORM changelog. A new MikroORM version, a major included, is adapted inside RelKit and arrives in an ordinary release.

That holds only if nothing of MikroORM is part of Core. Three places break it today:

- **Migration files.** `relkit/database/migrations` re-exports MikroORM's `Migration`, and every generated migration file extends it and calls `addSql`. These files are application source that lives for years. RelKit gets its own `Migration` base class with the members the generator writes and the guide documents; MikroORM's class is wrapped beneath it.
- **Types.** Emitted declarations of the database area import `@mikro-orm/*`. A check reads the declarations reachable from every Core entry point and fails when one names a MikroORM type.
- **Values passed through.** Task 3.1 lists each place where Core hands an application's value to MikroORM or MikroORM's value to the application unchanged: the operators of `where`, ordering and relation loading, `sql` and `raw`, error classes, and the rows a repository returns. Each gets a type RelKit declares and a contract test that states the behaviour without naming MikroORM. A database error reaches the application as a RelKit error with a `RELKIT_DB_*` code.

The contract tests are what make a MikroORM major safe: it moves when they pass, and one of them proves that unchanged entities produce no new migration after the move.

`relkit/database/advanced` is removed (decision 13). It is MikroORM's entity manager and query builder as they are, so it changes when MikroORM does, and no wrapper can prevent that. An application then has two ways past the repositories, both Core and both RelKit's: the query builder of D13 for joins, grouping and aggregates, and `database.query` with `sql` for anything else. It was Labs, so its removal ships in `0.14.0` with a changelog entry that shows the old and the new form. Task 1.6 lists every use first, so nothing loses its only way.

### D13: A query builder RelKit owns

Decided by the owner on 2026-12-08 (decision 10). Without `advanced`, an application needs a typed way to write a join or an aggregate. Re-exporting MikroORM's query builder under a RelKit path would not help: the methods a developer calls would still be MikroORM's. So Core gets a query builder whose every name is RelKit's.

- **The entry.** `queryBuilder(database, Entity)` from `relkit/database`. It runs in the invocation's session and transaction, like a repository.
- **The returned object is RelKit's.** A class with its own methods; MikroORM's builder is a private field and never reaches the application. Without this, the chained methods would be MikroORM's again.
- **The types are declared by RelKit.** `where` and `orderBy` take the shapes the repositories take. The result type follows `select`.
- **A short list.** About eleven methods, such as `select`, `where`, `join`, `groupBy`, `having`, `orderBy`, `limit`, `offset`, `all`, `one` and `count`, with aggregate helpers such as `sum` and `count`. Task 3.4 takes the list from the queries the commerce example and the logistics application need beyond the repositories, and it is approved as a table, like the surface review, by the lead in the owner's place (`lead-decisions.md`). Each method is one RelKit maintains for good, so a method without a query that needs it is left out.
- **Filters apply at the entry.** An enabled filter of the entity is applied when the builder is created, and a filter without its params fails closed with `RELKIT_DB_FILTER_PARAMS`. This is the filtered path for queries the repositories cannot write (D1).
- **It wraps what MikroORM offers, and no more.** MikroORM has a query builder for SQLite, Postgres and MySQL. For MongoDB it has none, only `aggregate` with a raw pipeline, so RelKit builds none either: on a `mongo()` database `queryBuilder` is a type error, and the guide says that grouping, aggregates and joins are not available on MongoDB.

What RelKit does when MikroORM changes, in each case without a change to the export:

| MikroORM's change | RelKit's work |
| --- | --- |
| A method is renamed or moved | The forwarding line changes |
| A default or an option's meaning changes | The method sets the earlier behaviour explicitly |
| A capability is removed | That method builds its SQL itself |

Contract tests that name no MikroORM symbol state what each method returns, on SQLite, Postgres and MySQL and on the three runtimes. They are part of what a MikroORM version must pass before it moves (D7).

- **Alternative:** wrap all of MikroORM's entity manager and query builder. Rejected: it is as large as MikroORM and copies its shape, so a redesign there breaks it anyway.
- **Alternative:** ship it in 1.1. Rejected by the owner: a stable way to write these queries belongs in 1.0.

## Risks

- **A promise on code that is one week old.** → The surface review (D2), the per-database proof (D4), the commerce example (D6) and a `0.14.0` in between (D11).
- **A MikroORM major changes behaviour beneath an unchanged API.** → The contract tests of D12 state Core's behaviour without naming MikroORM, and a MikroORM version moves only when they pass on the three runtimes and the four databases. One of them proves that unchanged entities produce no new migration.
- **Replica pairs are slow or flaky in CI.** → Replay is paused and resumed by command, not by waiting; each leg has a time limit; the job is split by database if a leg passes eight minutes. A flaky pair is fixed before the move, not retried.
- **A capability fails on MySQL or MongoDB.** → It becomes "not offered" there with a type error and a line in the guide (D4). The row moves only after that refusal has its test.
- **The query builder is designed in a hurry and frozen.** → Its list comes from queries two applications need, the owner approves it as a table, and a method can be added in a minor but not removed.
- **Something only `advanced` could do has no replacement.** → Task 1.6 lists every use before the removal, and a use without a replacement goes to the owner. `database.query` runs any SQL.
- **`1.0.0` is published from a commit the gate never saw.** → The gate runs on the candidate, and the check refuses a major changeset when package code changed after it (D10).
- **The review renames many names.** → Each rename is one changeset with `Before:` and `After:`; the samples that use them are the commerce additions of this change, written after the review.
- **The 1.0 release finds a defect in the release tooling at a major bump.** → The CI gate's release rehearsal runs the real versioning command on the pull request, and task 9.3 tests the check that changes behaviour.
- **MikroORM ships a major soon after 1.0.** → D7 and D12 say what happens: RelKit adapts inside, and applications upgrade RelKit as usual.

## Decisions by the owner (2026-12-08)

1. **The reference machine is the Apple M1 Pro with 10 cores.** Confirmed. It was "decided by the lead under the owner's delegation, to revisit" in `meet-1-0-criteria`.
2. **The memory budget is 260 MiB.** Confirmed: `relkit check` may add at most 260 MiB to the peak memory of the project's own `tsc` at 100 functions, judged on the median of three runs. Same origin as decision 1.
3. **The database capabilities are made stable before 1.0, in one change with the 1.0 release.** The owner's words: "let's stable the mikro orm modules first in an openspec change include the 1.0 release and stable mikro orm APIs".
4. **MikroORM is RelKit's concern, never the application's.** This replaces the earlier decision of the same day that `relkit/database/advanced` is Core. The owner's words: "relkit developers never bother about mikro orm upgrades or changes, if mikro orm release new broke version i should handle that internally with the same exposed apis without changes. so for relkit developers it's a patch upgrade". An API that is MikroORM's own cannot keep that promise (D12).
5. **Every deprecated API is removed in `1.0.0`.** The three behind a `RELKIT_DEPRECATED_*` code, the alias `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`, each with its old and new form in the changelog. After 1.0 a removal waits for 2.0, so none is carried in.
6. **Two releases.** `0.14.0` with the move, then `1.0.0` (D11).
7. **The date.** 1.0 ships when the gate of D10 passes, not in the first quarter of 2027. The owner's words: "the estimation is wrong, in this AI era, work is done faster". The versioning page states the release date and drops the target.
8. **The surface review is approved.** Every row of `surface-review.md`: seven changes (`databaseAccess: "read"` in place of `database: "read"`; the review first proposed `access: "read"`, and the lead chose `databaseAccess` because `access` is already a function's authorization rule, `kind` on `defineView`, typed filter params, typed hook arguments, the table `relkit_audit_records`, the attribute `relkit.database.target_reason`, `enabled` in place of `default` on a filter), the variable `RELKIT_CAUSAL_SECRET`, and every other name kept.
9. **The audit record holds the row's primary key, and the causal token is signed** (D3).
10. **A query builder RelKit owns is Core in this change** (D13). Its method list comes to the owner as a table before it is built.
11. **`0.14.0` is used in the logistics application before 1.0**, the typed filters and hooks are measured against the budgets when they are written, and phases 2 and 3 are separate with four hours each.
12. **RelKit wraps only what MikroORM offers.** The query builder is not built for MongoDB, because MikroORM has none there; it is a type error with a line in the guide.
13. **`relkit/database/advanced` is removed.** No Labs last resort: an application never meets MikroORM or an experimental database API. The query builder and `database.query` replace it.
14. **This change does not edit the docs site.** Another session rewrites it; every docs update is recorded in `docs-notes.md` (see "Constraint").

## Open questions

None.
