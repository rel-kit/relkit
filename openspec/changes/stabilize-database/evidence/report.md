# Evidence report

Facts the phases build on. Paths are relative to the repository root. Measured on the development machine (Apple silicon, 10 cores, 16 GB, under load from other sessions) on 2026-12-08, at commit `499efb34f` plus a fresh build of `relkit`, `@relkit/postgres`, `@relkit/mysql`, `@relkit/mongodb`, `@relkit/testing` and `@relkit/client`. Bun is `1.3.10`. Node 22 and Node 24 were not run (see `final-gate.md`).

## 1.2 Tests of the four capabilities today

Durations are wall time of one run of the file alone.

| Test | Capability | Runner | Workflow that runs it today | Duration |
| --- | --- | --- | --- | --- |
| `packages/relkit/tests/database/filters.test.ts` (5 tests) | Filters, SQLite | Vitest on Node (`node:sqlite`) | None. Only `bun run test:packages`, which `test:all` and `verify` call locally | 0.8 s |
| `packages/relkit/tests/database/hooks-audit.test.ts` (3 tests) | Hooks and audit, SQLite, with spans | Vitest on Node | None, as above | 0.8 s |
| `packages/relkit/tests/database/views.test.ts` (3 tests) | Views `virtual` and `view`, SQLite | Vitest on Node | None, as above | 1.2 s |
| `packages/relkit/tests/database/replicas.test.ts` (6 tests) | Replica routing and the causal token, without a real replica | Vitest on Node | None, as above | 3.3 s |
| `packages/client/tests/causal-fetch.test.ts` (1 test) | The client's causal token | `bun:test` | None, as above | 0.15 s |
| `packages/relkit/tests/database/conformance/labs-conformance.ts` | Filters, SQLite | Conformance script | None; by hand | under 1 s |
| `integrations/packages/postgres/tests/conformance/labs-conformance.ts` | Views (three kinds), hooks and audit, Postgres | Conformance script | None; by hand | 17 s with the container start |
| `integrations/packages/postgres/tests/conformance/replica-conformance.ts` | Read replicas, Postgres pair | Conformance script | None; by hand | 5 s |
| `integrations/packages/mysql/tests/conformance/replica-conformance.ts` | Read replicas, MySQL pair | Conformance script | None; by hand | 30 s |
| `integrations/packages/mongodb/tests/conformance/replica-conformance.ts` | Read replicas, MongoDB replica set | Conformance script | None; by hand | 42 s |
| `tests/integration/database-replicas.test.ts` (1 test) | Read replicas through the generated server, Postgres pair | `bun:test`, skipped without `RELKIT_TEST_DOCKER=1` | None. Only `bun run test:integration`, local | 5.9 s |
| `tests/unit/maturity-database-labs.test.ts` (7 tests) | The tier of the four rows, not their behaviour | `bun:test` | `checks.yml` (`bun run test:unit`) | 7.6 s |

Tests that touch a capability's names without testing it: `packages/relkit/tests/database/telemetry-spans.test.ts` and `integrations/packages/otlp/database-telemetry.test.ts` assert `relkit.database.entity` and `relkit.database.target`; `packages/relkit/tests/database/query.test.ts` holds the one test of `entityManager` (see 1.6).

What the phases must know:

- **No workflow runs any behaviour test of the four capabilities.** `checks.yml` runs `test:postgres`, `test:mysql` and `test:mongodb`, which are `bun test` over the driver packages' `*.test.ts` files; none of those files covers a capability, and the conformance scripts are not `*.test.ts`. `core-runtimes.yml` runs `postgres-conformance`, `mysql-conformance` and `mongodb-conformance` through `scripts/runtime-features.sh`, and no capability script.
- The four Vitest files import `node:sqlite` through `NodeSqliteDialect`, so they run on Node only. `bun x --bun vitest` fails every test with "Cannot destructure property 'DatabaseSync'". The Bun proof of a capability is its conformance script.
- The conformance scripts import the built packages. A stale `dist` gives a stale result: build before running.
- The header of `packages/relkit/tests/database/views.test.ts` says a materialized view is refused off Postgres. No test and no code does that (see 1.4).

## 1.3 Baseline: today's proofs on Bun

One run each, Bun `1.3.10`, `RELKIT_TEST_DOCKER=1`, Docker available.

| Proof | Database | Result |
| --- | --- | --- |
| `packages/relkit/tests/database/conformance/labs-conformance.ts` | SQLite (Bun's driver) | pass |
| `integrations/packages/postgres/tests/conformance/labs-conformance.ts` | Postgres, container | pass: views, hooks and audit |
| `integrations/packages/postgres/tests/conformance/replica-conformance.ts` | Postgres primary and streaming replica | pass |
| `integrations/packages/mysql/tests/conformance/replica-conformance.ts` | MySQL 8.4 source and replica | pass |
| `integrations/packages/mongodb/tests/conformance/replica-conformance.ts` | MongoDB 8.0 replica set with a secondary | pass |
| `tests/integration/database-replicas.test.ts` | Postgres pair | pass: 1 test, 8 assertions |

No failure. Node 22 and Node 24 were not run in this phase.

## 1.4 The table of D4, measured

Bun `1.3.10`; MySQL `8.4` and MongoDB `8.0` (single-node replica set) in containers with the images CI pins. The probes are kept as the start of the capability scripts of task 4.3:

- `integrations/packages/mysql/tests/conformance/capabilities-conformance.ts` (`RELKIT_TEST_MYSQL_URL`)
- `integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts` (`RELKIT_TEST_MONGO_URL`)
- `packages/relkit/tests/database/conformance/views-conformance.ts` (SQLite)

Each section runs on its own database and prints pass or fail, and the script exits with 1 when a section fails. So each of the three exits with 1 today, on the cells below that cannot be offered. Phase 4 turns those sections into a check of the refusal.

| Capability | SQLite | Postgres | MySQL | MongoDB |
| --- | --- | --- | --- | --- |
| Filters | pass (baseline) | not run: no script covers it | pass | pass, a relation load included |
| Read replicas | type error (no replicas) | pass (baseline) | pass (baseline) | pass (baseline) |
| Views: `virtual` | pass | pass (baseline) | pass | cannot be offered |
| Views: `view` | pass | pass (baseline) | pass | cannot be offered |
| Views: `materialized` | cannot be offered | pass (baseline) | cannot be offered | cannot be offered |
| Hooks and audit | pass (unit tests only, on Node) | pass (baseline) | pass | pass |

The cells that did not pass, with what happens today:

| Cell | What happens today | Why it cannot be offered |
| --- | --- | --- |
| SQLite, `materialized` | `migrations.create` throws `Error: Not supported by given driver`, with no RelKit code | SQLite has no materialized views |
| MySQL, `materialized` | The same error at `migrations.create` | MySQL has no materialized views |
| MongoDB, `virtual` | Without a key field: `TypeError: Entity CustomerTotal opens on a mongo() entry, whose entities take the key t.id("objectId")`. With that key: MikroORM's `MetadataError: Virtual entity CustomerTotal cannot have primary key CustomerTotal._id` | `defineView` takes SQL text, and MongoDB runs no SQL. The two key rules contradict each other |
| MongoDB, `view` | **No error.** The migration creates no view, and the repository reads a collection that does not exist: `count()` returns 0 where the view has 1 row | The query is SQL text; nothing turns it into a MongoDB view |
| MongoDB, `materialized` | The migration creates nothing; `refresh()` throws `TypeError: em.refreshMaterializedView is not a function` | The same, and MikroORM's MongoDB entity manager has no refresh |

What phase 4 must do:

- 4.1 has nothing to fix: no cell failed that can be offered.
- 4.2 refuses five cells. Types can express all of them, because the kind is in the view's type and the dialect is in the entry: a `materialized` view on a `sqlite()` or `mysql()` entry, and any view on a `mongo()` entry. Add a start error too, since a service can be opened without the typed config. The MongoDB `view` cell is the urgent one: it returns wrong data silently.
- Two cells have no script: filters on Postgres, and hooks with the audit trail on Bun's SQLite driver. 4.3 and 5.1 need them, because 7.1 requires every offered cell tested in CI on the three runtimes. The Postgres `labs-conformance.ts` and the SQLite `labs-conformance.ts` are the places.
- MongoDB views: not offered, any kind (`lead-decisions.md`, decision 5).

## 1.5 Deprecated APIs of the published packages

Dates are the dates of the version commits. `CHANGELOG.md` carries no dates.

| API | Package | Deprecated in | Date | Code | Still works today |
| --- | --- | --- | --- | --- | --- |
| The whole package `@relkit/app` (its root re-exports `relkit/app`) | `@relkit/app` | `0.9.0` | 2026-11-15 | `RELKIT_DEPRECATED_APP_PACKAGE` | Yes: `packages/app/src/index.ts` warns once and re-exports `relkit/app`; `relkit check` reports a warning and passes |
| `defineBetterAuthService(options)` with Better Auth options in place of `{ auth }` | `@relkit/better-auth` | `0.9.0` | 2026-11-15 | `RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS` | Yes: the overload is kept in `packages/better-auth/src/index.ts`, warns and builds the service |
| The `logging` option of `defineTask` | `relkit` | `0.9.2` | 2026-11-24 | `RELKIT_DEPRECATED_TASK_LOGGING` | Yes: accepted and shown in the graph, without effect; `relkit check` warns (`packages/cli/src/commands/task-option-warnings.ts`) |
| `z` of `relkit/schema` | `relkit` | `0.9.0` | 2026-11-15 | none | Yes: `export const z = s` in `packages/relkit/src/schema/builder.ts` |
| `dropped` in the answer of `/_relkit/v1/storage` | `@relkit/inspector` | `0.9.1` | 2026-11-19 | none | Yes: returned beside `recordsLostBeforeHistory.byInspectionBuffer` in `packages/inspector/src/tool-backend.ts` |
| `producerDropped` in the same answer | `@relkit/inspector` | `0.9.1` | 2026-11-19 | none | Yes: returned beside `recordsLostBeforeHistory.byApplicationProducer` |

These are the only `@deprecated` tags in the published packages' sources (five tags; `@relkit/app` is deprecated as a package and has no tag). Each has been deprecated for at least one minor release: `0.10.0` is of 2026-12-01.

What phase 9 must know: removing `RELKIT_DEPRECATED_APP_PACKAGE` means removing the package `@relkit/app`, which is at `0.13.1` in the fixed group. Task 9.1 has to say what happens to it at `1.0.0`: not published at `1.0.0` and deprecated on npm (the owner's step), or published once more as an empty package that throws. The first is the recommendation (`lead-decisions.md`, decision 7).

## 1.6 Uses of `relkit/database/advanced`

Searched: `packages/`, `integrations/`, `examples/`, `templates/`, `tests/`, `scripts/`, `docs/`, `openspec/specs/` and `apps/docs` (read only). The owner's logistics application is outside this repository and is not covered; task 8.5 finds its uses.

**No application code uses it.** No example, template, integration or package source imports `relkit/database/advanced`, `entityManager` or `orm`. What names it:

| Where | What | Replacement or action in 3.7 |
| --- | --- | --- |
| `packages/relkit/src/database/advanced.ts`, `advanced-orm.ts` | The module | Removed |
| `packages/relkit/package.json`, export `./database/advanced` | The entry point | Removed |
| `tests/types/tsconfig.json`, path `relkit/database/advanced` | A path mapping | Removed |
| `scripts/maturity-features.ts`, `LABS_SOURCES_BY_FEATURE` | The Labs sources entry and its comment | Removed |
| `packages/relkit/tests/database/query.test.ts`, "entityManager returns the session's entity manager" | The module's one test: it counts rows inside a transaction | Removed; the query builder's contract test "rolls back with the invocation" (3.6) covers the session |
| `packages/relkit/src/database/session.types.ts`, `activate-database.types.ts`, `activate-database.ts` | Comments that say the internal entity manager is "for `relkit/database/advanced`" | Reword: internal to RelKit |
| `packages/relkit/src/diagnostics/codes/database.ts`, the fix of `RELKIT_DB_QUERY_DIALECT` | "or MikroORM's MongoDB entity manager through `relkit/database/advanced`" | **No replacement** on MongoDB: see below |
| `docs/adr/0010-mikroorm-database-module.md` | The decision that it is Labs | The note of 3.7 |
| `openspec/specs/database-module/spec.md`, `release-stability/spec.md` | Requirements that name it | The delta specifications of this change |
| `apps/docs/content/docs/modules/database/models.mdx` (lines 100 to 101) | Prose that points at `entityManager(database)` for MikroORM's query builder | The query builder of D13; a line for `docs-notes.md` |
| `apps/docs/content/docs/errors/relkit-db-query-dialect.mdx` | Generated from the diagnostic above | Regenerated when the diagnostic changes: a forced edit |
| `apps/docs/content/docs/api/database.mdx`, `api/public.mdx`, `_snippets/generated/exports/database.mdx` | Generated reference | Regenerated: a forced edit, if `generate:check` requires it |

The one use without a replacement: on a `mongo()` entry `database.query` is refused (`RELKIT_DB_QUERY_DIALECT`) and the query builder is a type error (decision 12), so after the removal a MongoDB application has the repositories and nothing else. Today the diagnostic sends it to `relkit/database/advanced`. Recommendation, recorded as decision 6 of `lead-decisions.md`: accept it, as decision 12 already does for grouping, aggregates and joins, and change the fix text to "Use the repository methods."

## 2.6 What the typed filters and hooks cost

One run each on the development machine, Bun `1.3.10`, TypeScript `7.0.2`, under load from other sessions (load average 13 to 28). Before is commit `07a8aeb3d`, after is commit `807a90e61` (task 2.2). The peak memory is the maximum resident set size that `/usr/bin/time -l` reports for the command and its children.

| Measurement | Before 2.2 | After 2.2 | Change |
| --- | --- | --- | --- |
| `relkit check` on `examples/commerce`: peak memory | 441 MiB | 428 MiB | −3 % |
| `relkit check` on `examples/commerce`: time | 8.2 s (first run, cold) | 2.7 s (warm) | not comparable |
| Type-check of `packages/relkit` sources (`tsc -p tsconfig.json --noEmit`, not incremental, with `--extendedDiagnostics`): peak memory | 1268 MiB | 1262 MiB | −0.4 % |
| The same: time | 2.9 s | 1.6 s | within the load's noise |
| The same: memory the compiler reports | 805 775 K | 804 873 K | −0.1 % |
| The same: types | 514 506 | 513 517 | −0.2 % |
| The same: instantiations | 1 232 123 | 1 235 546 | +0.3 % |

Neither memory figure grew, so the types were not simplified further. The times say nothing: the first `relkit check` ran cold and the machine's load changed between the runs. The compiler's own counts are the stable figures, and they moved by under half a percent.

What this does not show:

- The commerce example declares no filter and no hook, so its figure is the cost for entities that use neither: one more type parameter on `Entity` and `defineEntity`. The typed forms are exercised by `tests/types/database-filters-hooks.ts` only. Task 6.1 adds a filter and a hook to the example, and the figure should be read again then.
- This is not the budget measurement. The 260 MiB budget is about what `relkit check` adds to the project's own `tsc` at 100 functions, on the median of three container runs on the quiet reference machine. That run is in `final-gate.md`.

How the types were kept small: a filter's params are read from its `where` callback with one conditional type per filter; a read's `filters` looks at its own entity only, not at its relations (`lead-decisions.md`, decision 12); the hook types reuse `Insert`, `Update`, `Row` and `KeyWhere`, and are resolved only for an entity that declares hooks.

## 3.1 Where Core handed a value to or from MikroORM unchanged

Read from the source of `packages/relkit/src/database` at commit `3903f44b3`. "Contract test" names the file under `packages/relkit/tests/database/contract`.

| Place | What passed through | Type declared by | What task 3.1 did | Contract test |
| --- | --- | --- | --- | --- |
| `where` of every read and bulk write | The object goes to MikroORM's `find`, `count`, `nativeUpdate` and `nativeDelete` after RelKit drops `undefined` values | RelKit: `Where` and `FieldOperators` (`$eq`, `$ne`, `$in`, `$nin`, `$gt`, `$gte`, `$lt`, `$lte`, `$like`, `$ilike`, `$exists`, `$and`, `$or`, `$not`) | Nothing in the code; the TSDoc no longer calls the format MikroORM's | `where-order-rows.test.ts`: equality, `null`, `undefined`, each operator SQLite runs, `$and`, `$or`, `$not` |
| `orderBy` | The object or list goes to MikroORM's `orderBy` | RelKit: `OrderBy` (`"asc"` or `"desc"` per field) | The same | `where-order-rows.test.ts`: one field, a list, with `limit` and `offset` |
| `populate` | The list of relation names goes to MikroORM's `populate` | RelKit: `RelationNames` and `WithRelations` | Nothing | `where-order-rows.test.ts`: a `belongsTo` and a `hasMany` |
| Returned rows | `toRow` already turns MikroORM's entity into a plain object. `database.query` returned the driver's rows as they were: `node:sqlite` gives objects without a prototype, `bun:sqlite` plain ones | RelKit: `Row`, `WithRelations` | `database.query` now returns plain objects on every driver | `where-order-rows.test.ts` and `sql-errors.test.ts`: the prototype is `Object.prototype`, a relation holds its key until populated, dates are `Date` |
| `sql` and `raw` | RelKit compiles the statement itself; MikroORM's `execute` gets text and parameters | RelKit: `SqlStatement`, `SqlParameter` | Nothing | `sql-errors.test.ts`: bound values, `raw`, a nested statement, a write that rolls back with the invocation |
| Errors | **Every failure of MikroORM or the driver reached the handler as MikroORM's class** (`UniqueConstraintViolationException`, `ValidationError` and the others), and `RELKIT_DB_COMMIT_FAILED` carried one as its `cause` | MikroORM | `database-failure.ts`: the built-in repository methods, `database.query` and `database.transaction` reject with `DatabaseError` and one of seven new codes; the cause is a plain `Error` named `DatabaseDriverError` | `sql-errors.test.ts`: one test per code that SQLite can raise, and that the callback's own error passes through `database.transaction` unchanged |
| The `Migration` base class | MikroORM's class, re-exported | MikroORM | Task 3.2 | `migration-class.test.ts` |
| `createTestDatabase` of `@relkit/testing` | The activation, with MikroORM's instance as `orm` | MikroORM | Task 3.2: `TestDatabase` | none of its own; the declaration check covers the type |

Not covered by a SQLite test, because SQLite cannot raise them or run them: `RELKIT_DB_LOCK_CONFLICT`, `RELKIT_DB_CONNECTION_FAILED`, and the operators `$ilike` (Postgres) and `$exists` (MongoDB). They are in `final-gate.md` for phase 4.

What stays outside the contract: an operator that `FieldOperators` does not declare. It does not type-check, and at run time it still reaches MikroORM, so a JavaScript caller or a cast can use one of MikroORM's other operators. RelKit promises only the declared list (`lead-decisions.md`, decision 24).

## Phase 4: the capability scripts, by database

One run each on Bun `1.3.10` on 2026-12-09, one container at a time and stopped afterwards: Postgres through `RELKIT_TEST_DOCKER=1`, `mysql:8.4` and `mongo:8.0` (a single-node replica set) with the images CI pins, through `RELKIT_TEST_MYSQL_URL` and `RELKIT_TEST_MONGO_URL`. Node 22 and Node 24 are in `final-gate.md`.

| Script | Sections | Result |
| --- | --- | --- |
| `packages/relkit/tests/database/conformance/labs-conformance.ts` (SQLite, Bun's driver) | filters; hooks and audit | pass |
| `packages/relkit/tests/database/conformance/views-conformance.ts` (SQLite, Bun's driver) | `virtual`; `view`; `materialized` is refused with `RELKIT_DB_VIEW_DIALECT` | pass |
| `integrations/packages/postgres/tests/conformance/labs-conformance.ts` | views, all three kinds; filters; hooks and audit | pass |
| `integrations/packages/mysql/tests/conformance/capabilities-conformance.ts` | filters; `virtual`; `view`; `materialized` is refused and no table is created; hooks and audit; error codes (unique key, foreign key, a statement on a missing table) | pass |
| `integrations/packages/mongodb/tests/conformance/capabilities-conformance.ts` | filters; filters on a relation load; each view kind is refused, beside an ObjectId entity and alone, and nothing is created; hooks and audit; error code of a unique key | pass |

The scripts are not type-checked by any `tsconfig.json`: `bun` and Node strip their types. A one-off check found only the loose typing they already had (a service passed through a helper typed `Service`, and a repository map typed `Rows`); the `@ts-expect-error` of the MongoDB views is used.

## 8.2 and 8.3: the move on an `api` project and on the commerce example

One run each on 2026-12-09 at `8c71a8653`, on Bun `1.3.10` and on Node `24.22.2`. Every publishable package was packed from the branch (`scripts/release-check-artifacts.ts`) and served by the local registry of `scripts/pack-and-smoke-create-relkit-pack.ts`; both projects installed from it, and the installed `relkit` was checked to hold the branch's code. Postgres is the `pgvector` image of CI on Postgres 16, as a primary and a streaming replica. Each project was checked (`relkit check`, `tsc --noEmit`), migrated with a migration that `relkit db migrate create` generated, built with `relkit build`, and started on Bun (`relkit start` run by Bun), then built with `relkit build --runtime node` and started with Node 24. An HTTP probe drove each server.

- **`api` project:** `create-relkit --template api`, then `relkit add database --driver postgres`. A `Note` entity with a `tenant` filter that is on by default, an audit trail and an `afterInsert` hook that throws on one title; a `TenantNotes` view (`kind: "view"`) that counts notes per tenant; replicas through `postgres({ replicas: [...] })`; a probe service and its routes.
- **Commerce example:** `examples/commerce` copied, with its entry on `postgres({ replicas: [...] })` in place of SQLite and its migrations generated again for Postgres. Two changes were needed beside that: `providers.default` became `providers.inngest`, because a Postgres entry also runs jobs and `relkit check` refuses two `default` job entries (`RELKIT_APP_ENTRY_NAME_CONFLICT`, as designed); and `inngest` and `@sentry/*` were added, which the repository's workspace provides to the example. The example's own `Order` filter, `StoreSales` view, query builder report, hook and audit trail were driven through its routes, with a probe service for the unfiltered read, the hook and the audit rows.

| Proof | `api`, Bun | `api`, Node 24 | commerce, Bun | commerce, Node 24 |
| --- | --- | --- | --- | --- |
| A filter on by default hides another tenant's rows | pass | pass | pass | pass |
| The filter fails closed without its params (`RELKIT_DB_FILTER_PARAMS`) | pass | pass | pass | pass |
| A hook that throws fails the write and undoes it; no audit record is left | pass | pass | pass | pass |
| An audit record names the entity, the action, the key and the fields, and holds no value | pass | pass | pass | pass |
| A view is read after the generated migration | pass | pass | pass, after the fix below | pass, after the fix below |
| Replica (8.3): with replay paused, the request after a write, with the causal token, reads the written row; without the token it reads the replica, where the row is not | pass | pass | pass | pass |
| Replica (8.3): after replay resumes and catches up, a read with the token goes to the replica (it returns a value changed on the primary alone while replay is paused again) | pass | pass | pass | pass |

**Fix found by the proof (`8c71a8653`).** On Postgres a view's `count(*)` and `sum()` come back as strings, so the commerce `StoreSales` view returned `"2"` for a `t.integer()` field and its route failed its output schema with a 500. A view's integer field is now read through MikroORM's `double` type, which returns a number. The Postgres `labs-conformance.ts` had cast `count(*)::int`, which hid it; the cast is gone, and the script fails without the fix and passes with it. Rerun with the fix: the Postgres `labs-conformance.ts` on Bun and Node 24, the MySQL `capabilities-conformance.ts` on Bun and Node 24, the SQLite `views-conformance.ts` on Bun and Node 24, and the `packages/relkit` database tests (132).

## The GitHub run of task 5.3

Dispatched on 2026-12-10 on `ec6bc4052`, after the push. Run 48470883835 of `core-nightly.yml` passed. Run 48470898351, with `failing_fixture=true`, failed at its step "Fail on purpose for the failing fixture", as it must. Every leg is under eight minutes, so the replica job stays one job (decision 33).

| Job | Bun 1.3.10 | Node 22 | Node 24 |
| --- | --- | --- | --- |
| Runtime features (the four capability suites and the query builder contract) | 6 min 7 s | 5 min 14 s | 5 min 27 s |
| Read replicas | 1 min 53 s | 1 min 42 s | 1 min 35 s |
