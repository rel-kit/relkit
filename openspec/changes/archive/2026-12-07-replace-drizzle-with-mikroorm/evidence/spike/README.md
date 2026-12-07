# Phase 0 spike: MikroORM 7.2.13

Scratch code for tasks 0.1 to 0.8 of `replace-drizzle-with-mikroorm`. Nothing here is framework code and
nothing under `packages/` changed. Run on macOS arm64 (10 cores, 16 GB) on 2026-12-05 against local Docker
containers: `pgvector/pgvector:pg16`, `mysql:8.4`, `mongo:8` as a single-node replica set and as a standalone
server. Install with `npm install` in a copy of this folder; each script takes the database kind as its
argument (`sqlite`, `postgres`, `mysql`, `pglite`, `mongo`, `mongo-standalone`). Raw outputs are in `results/`.

| File | What it is |
| --- | --- |
| `src/entities.ts` | `users` and `memberships` as `defineEntity` schemas, SQL and MongoDB variants |
| `src/service.ts` | A hand-written stand-in for `defineDatabase`: the seven methods, plain rows, `extend` |
| `src/bun-sqlite-dialect.ts` | The Kysely dialect on `bun:sqlite`; `reader` from the statement's column count |
| `src/orm.ts` | Opens MikroORM per kind; SQLite only through `@mikro-orm/sql`'s `SqliteDriver` |
| `src/data-model.ts` | The data-model service, its two functions and its tests, ported by hand |
| `src/upsert-keys.ts` | 0.1: an upsert with different `create` and `update` values, and the key MySQL acts on |

## 0.1 Port of `examples/data-model`

All six ported test groups pass on Node 22.23.2 with SQLite (`NodeSqliteDialect`), Postgres 16 and MySQL 8.4
(`results/0.1-data-model-node22.jsonl`): CRUD with one added method (`byEmailDomain`, plus
`findOneAndUpdate`) and one replaced method (`findOne` hiding inactive users) in `extend`; composite unique
selectors and the rejected partial key; rollback; a nested transaction that now joins in a savepoint (its
failure keeps the caller's write); `registerMember` and `updateUserEmail`; registration that commits both rows
or rolls both back when the replaced `memberships.insert` throws.

Upsert (`results/0.1-upsert-keys.jsonl`), built as `insert … on conflict (<where keys>) merge(<update>)`:

| Database | Statement | `update` ≠ `create` | Conflict on a key other than the declared one |
| --- | --- | --- | --- |
| SQLite | `insert … on conflict (email) do update set active = ? returning id` | Insert keeps `active = true`; the second call sets `false` on the same row | Error: `UNIQUE constraint failed: users.id` |
| Postgres | `insert … on conflict ("email") do update set "active" = ? returning "id"` | Same | Error: duplicate key on `users_pkey` |
| MySQL | `insert … on duplicate key update active = ?` | Same | **No error**: the statement acted on the primary-key conflict and overwrote row 1's `email`. MySQL names no conflict target; it acts on whichever unique index (primary key included) conflicts first |

So on MySQL the declared `where` key is not in the statement. RelKit's `RELKIT_DB_UPSERT_KEY` type and run-time
rule is necessary but not sufficient there: a `create` that also holds another unique value can update a
different row. Way on (lead, under delegation, to revisit): on a `mysql()` entry RelKit's `upsert` drops
every unique column other than the `where` key from `create`'s conflict scope by checking for a row with
`select … for update` on the `where` key first, or documents the limit; task 2.3 decides with a test.

## 0.2 Better Auth adapter

Pass. `src/auth-adapter.ts` is a RelKit-owned adapter on `createAdapterFactory` (better-auth 1.7.7's
`createAdapter` is deprecated in favour of it) over MikroORM, with `create`, `findOne`, `findMany`, `count`,
`update`, `updateMany`, `delete` and `deleteMany`, each on its own forked session. `src/auth-entities.ts` turns
`getAuthTables` into entities by the rules of decision 10. With `emailAndPassword` and `organization()`
(seven tables), sign-up, sign-in, `getSession`, `createOrganization`, `listMembers` and a rejected wrong
password pass on SQLite and Postgres, on Node 22.23.2 and Bun 1.3.10 (`results/0.2-auth-*.json`).

Schema check: the adapter registers one with `registerSchemaCheck(adapter, createSchemaCheck(find, "database"))`,
where `find` introspects the tables through MikroORM's `DatabaseSchema.create` and returns
`diffSchema(getExpectedSchema(options), tables)`. After `alter table session drop column ipAddress`, both the
explicit check and Better Auth's own runtime check before the next sign-in fail with "Database schema
mismatch … Missing columns session.ipAddress". Those helpers come from `@better-auth/core/db/internal`, an
internal entry: RelKit pins `better-auth` and wraps the error as `RELKIT_AUTH_SCHEMA_MISMATCH` with its own fix
(`relkit auth generate`, then `relkit db migrate up`) instead of Better Auth's `npx auth migrate`.

Mapping rows of decision 10 against better-auth 1.7.7's `DBFieldType` and `DBFieldAttributeConfig`
(`results/0.2-auth-mapping-postgres.json`, Postgres DDL and a sign-up round trip with numeric ids):

| Field | Finding | Correction |
| --- | --- | --- |
| `type` union | `"string" \| "number" \| "boolean" \| "date" \| "json" \| "string[]" \| "number[]" \| string literal array` | None; every member has a row |
| `"json"` | `jsonb`; `{ theme: "dark" }` round-trips | None |
| `"string[]"`, `"number[]"` | No portable array column; with the adapter's `supportsArrays: true` a `t.json()` column stores a real JSON array and round-trips. With `false`, Better Auth writes a JSON string into it | Map to `t.json()`, not `t.array(...)`; the adapter declares `supportsArrays: true` |
| `bigint: true` | `bigint`; `9007199254740993` round-trips exactly and Better Auth returns a `bigint` | None |
| numeric ids | `advanced.database.generateId: "serial"`: `id` becomes `serial`, every reference column `int`; Better Auth returns ids as strings (`"1"`). `session.activeOrganizationId` has no `references` and stays a string column | Row names `generateId: "serial"` |
| `references.onDelete` | Type allows `"no action" \| "restrict" \| "cascade" \| "set null" \| "set default"`; absent on most plugin fields (only `session.userId` and `account.userId` set `cascade`). Better Auth's own migrator writes `cascade` when it is absent | An absent `onDelete` maps to `cascade`, as Better Auth's migrator does |
| enum (`["user", "admin"]`) | `text` with a check constraint | None |
| Table `indexes` | `DBTableIndex` (`fields`, `unique`, `name`) exists on a table; none of the tested plugins set it | New row: table `indexes` map to entity-level `indexes` and `uniques` |
| `sortable`, `validator`, `transform`, `onUpdate`, `returned`, `input` | JavaScript-layer only | New row: not written to the entity |

## 0.3 Dev loop and check memory

Pass. `src/bench-dev-loop.ts` uses the benchmark's own generator and measurers
(`scripts/dev-loop-benchmark/*`) on the 100-function app, once as generated and once with 30 `defineEntity`
entities (seven fields each, a `manyToOne` to the previous one) in a module that opens MikroORM on SQLite
through the Bun dialect and creates the schema at import; function 1 of each of the ten services counts rows
of one entity, so every service's graph holds the ORM. 20 saves each, Bun 1.3.10, on the host (not the
reference container), one measured run (`results/0.3-dev-loop.json`):

| App | Reload median | Reload p95 | `relkit check` peak | Project `tsc` peak | Check adds |
| --- | --- | --- | --- | --- | --- |
| 100 functions | 625 ms | 736 ms | 612.5 MiB | 294.0 MiB | 318.5 MiB |
| 100 functions + 30 entities | 734 ms | **842 ms** (budget 1,000 ms) | 653.0 MiB | 445.3 MiB | **207.7 MiB** (budget 260 MiB) |

The entities add about 110 ms to a reload, 40.5 MiB to `relkit check` and 151 MiB to the project's own `tsc`
(MikroORM's deep entity types are paid by `tsc`, which the criterion subtracts). The host's baseline already
reads 318.5 MiB for "check adds", above the budget the reference container measures as met, so host memory
numbers are noisier than the container's; the entity run is under the budget either way. The entity module
lives in `src/platform/database` here because a function may not import another service's files
(`RELKIT_DOMAIN_BOUNDARY`); in the real module entities are reached through `context.database`.

## 0.4 Runtimes, SQLite dialects and installs

Pass. `src/dialect.ts` checks, per dialect, a query that returns rows, an update that matches none, an
`insert … returning`, a commit, a rollback, and a savepoint whose failure keeps the writes before and after
it; `src/data-model.ts` runs the ported example. Both pass on SQLite and Postgres on Bun 1.3.10, Node 22.23.2
and Node 24.22.2 (`results/0.4-matrix.jsonl`). SQLite runs only through `@mikro-orm/sql`'s `SqliteDriver`:
`NodeSqliteDialect` on Node, `src/bun-sqlite-dialect.ts` on Bun, whose `reader` is
`statement.columnNames.length > 0` (it covers `returning` and `pragma` with no SQL parsing; MikroORM's own
Node dialect uses a regular expression instead). `@mikro-orm/sqlite` and `better-sqlite3` are never installed.

Node 22.12.0 (below 22.17, `results/0.4-node-22.12.txt`): MikroORM 7.2.13 loads and the example passes on
Postgres and, with `--experimental-sqlite`, on SQLite. Without the flag `NodeSqliteDialect` fails at once
(`node:sqlite` is flagged before 22.13). Nothing in MikroORM checks its `engines` (`>= 22.17.0`) at run time;
npm warns at install and pnpm fails only with `engine-strict`. The decided floor of 22.17 stands, as
MikroORM's declared engine.

Installs (`install/`, `results/0.4-install.txt`): two stand-in packages packed with `npm pack`,
`relkit-spike-core` (`@mikro-orm/core`, `@mikro-orm/sql`, `kysely`, exact pins) and `relkit-spike-postgres`
(`@mikro-orm/core` and `@mikro-orm/postgresql`, exact pins, `relkit-spike-core` as a peer), installed into an
application whose manifest names only those two. With Bun 1.3.10, npm 11.19.1 and pnpm 10.34.9: one copy of
`@mikro-orm/core` on disk, the `MikroORM` class from both packages is the same object, no `*.node` addon,
and the manifest names no `@mikro-orm/*` package. Bun printed a 404 for the peer, because the stand-in is not
on the registry, and still installed it and exited 0. The rule this proves: every RelKit package that
carries a MikroORM package also lists `@mikro-orm/core` at the same exact version as a dependency.

## 0.5 Transactions, savepoints and speed

Pass on every bar. Bars set by the user on 2026-12-05: readers' p95 with a savepoint per write at most 1.2×
without; MikroORM `update` and `delete` median at most 2× today's Drizzle service, on SQLite and Postgres.

**Two SQLite writers** (`src/transactions.ts`, `src/sqlite-busy.ts`, `src/sqlite-two-processes.ts`):

| Case | Result |
| --- | --- |
| Two invocations, one ORM (one connection), one transaction each, the first held 200 ms | The second waits and then commits (`first begin, first commit, second begin, second commit`), on Node and Bun. Kysely's SQLite driver serializes the one connection, so every query of the second invocation, reads too, waits for the first transaction |
| Two ORMs on one file in one process | The second fails at once with `database is locked`; with `busy_timeout = 5000` (journal `delete` or `wal`) it still fails after 5 s, because the synchronous driver's busy wait blocks the event loop the first transaction needs to commit |
| Two processes on one file, `busy_timeout = 5000` | The second waits about 1.4 s and commits, in `delete` and `wal` journal modes, on Node and Bun (`results/0.5-sqlite-two-processes.jsonl`) |

So the second writer waits and succeeds when RelKit keeps one connection per `sqlite()` entry per process and
sets `busy_timeout` on it. Functions on a `sqlite()` entry keep the invocation transaction; `"per-call"` is not
made the default.

**Nested calls and a caught error** on one invocation transaction with a savepoint per write, on SQLite and
Postgres (`results/0.5-transactions-*.json`): a nested call that throws rejects and its write is gone; two
nested calls started together both commit; a duplicate insert of a unique email raises
`UniqueConstraintViolationException`, the handler catches it, the next write succeeds, and the transaction
commits with `caller`, `together-1`, `together-2` and `after-caught`.

**Cost of the savepoint per write**, 500 inserts in one transaction, ms per write:

| Database | Plain | With savepoint | Added |
| --- | --- | --- | --- |
| SQLite, Node 22 | 0.055 | 0.104 | 0.049 |
| SQLite, Bun | 0.045 | 0.084 | 0.039 |
| Postgres 16, Node 22 (local Docker) | 0.499 | 1.514 | 1.015 |

**100 writes beside 8 readers** on Postgres, one invocation, readers on their own connections doing primary-key
reads: without savepoints the writer took 64 ms and readers' p95 was 0.771 ms; with a savepoint per write the
writer took 171 ms and readers' p95 was 0.767 ms. Ratio **0.995** (bar 1.2).

**`update` and `delete` against today's Drizzle service** (`src/speed.ts`, Bun 1.3.10, 300 rounds each, the
Drizzle service activated from its entry with `@relkit/drizzle` and its patched `drizzle-orm` from the
checkout; statements counted with a wrapper on `bun:sqlite` and with `pg_stat_statements`):

| Database | Method | Drizzle median | MikroORM median | Ratio (bar 2.0) | Statements, Drizzle / MikroORM |
| --- | --- | --- | --- | --- | --- |
| SQLite | `update` | 0.115 ms | 0.118 ms | **1.02** | 1 / 2 |
| SQLite | `delete` | 0.138 ms | 0.098 ms | **0.71** | 2 / 2 |
| Postgres | `update` | 0.831 ms | 1.504 ms | **1.81** | 1 / 2 |
| Postgres | `delete` | 1.134 ms | 1.100 ms | **0.97** | 2 / 2 |

The MikroORM `update` here is `nativeUpdate` then a select of the row; Drizzle's is one
`update … returning`. MikroORM 7.2.13's query builder has no `returning()`, so task 2.3 gets the single
statement on Postgres and SQLite from `em.execute` with the platform's `returning` or keeps two statements; the
Postgres ratio leaves little room. The Drizzle numbers include its default per-operation log line.

## 0.6 RelKit's tables out of the migration diff

Pass. `src/migration-diff.ts` fills a Postgres database with the six `relkit_*` tables from today's
`postgresBackendSql({})` (`results/relkit-backend.sql`), `drizzle."__drizzle_migrations"` and an existing
`users` table, then runs `orm.migrator.create()` (`@mikro-orm/migrations` 7.2.13) with four
`schemaGenerator` settings (`results/0.6-migration-diff.json`):

| Setting | `relkit_*` in the diff | Drizzle in the diff |
| --- | --- | --- |
| none | Six `drop table … cascade` and a dropped constraint | `drop table drizzle.__drizzle_migrations`, `drop schema drizzle` |
| `skipTables: [/^relkit_/]` | None | Still dropped |
| `ignoreSchema: ["drizzle"]` | Still dropped | None |
| **both** | None | None |

RelKit sets both on every Postgres database: `skipTables` from the entry's `tablePrefix` (default `relkit`)
and `schema`, and `ignoreSchema: ["drizzle"]` while a Drizzle history can exist. MikroORM's own
`mikro_orm_migrations` table is left out by the migrator itself.

Two findings for phase 4 and the adoption in 6.1:

- The diff renamed the existing `users_email_key` constraint to `users_email_unique` and named the new
  columns `organization_id`: MikroORM's default naming strategy is snake case. Adopting a Drizzle database
  unchanged needs the `columns: "preserve"` naming (property name as column name) and the existing constraint
  names, or `create --initial` emits renames.
- MikroORM 7.2.13's migrator takes no lock (no advisory lock or lock table in `@mikro-orm/migrations` or
  `AbstractMigrator`). The decided migrator lock is RelKit's own: `pg_advisory_lock` on Postgres,
  `GET_LOCK` on MySQL, a lock row or `begin immediate` on SQLite, around `relkit db migrate up` and the start
  entry.

## 0.7 Live MongoDB

Pass: MongoDB stays Core. `mongo:8` as a single-node replica set (`rs.initiate`, `directConnection=true`),
`@mikro-orm/mongodb` 7.2.13 with the `mongodb` 7.9.1 driver, on Node 22.23.2 and Bun 1.3.10:

- The ported example's repository methods and functions pass (`results/0.7-data-model-mongo.jsonl`): `id` is
  the serialized `_id`; `upsert` runs as `findOneAndUpdate` with `$set` for `update` and `$setOnInsert` for
  `create` and the entity defaults, in the transaction's session. MikroORM's entity defaults do not apply to
  that raw call, so RelKit fills them itself.
- `src/mongo.ts` (`results/0.7-mongo-rs-*.json`): a commit keeps the row and a rollback leaves none. A
  duplicate-key error caught by the handler aborts the transaction: the next write fails with
  "Transaction … has been aborted" and nothing commits, which is decision 21's
  `RELKIT_DB_TRANSACTION_ABORTED` case.
- A nested `em.transactional` inside a transaction does not nest on MongoDB: with a write inside it fails with
  `MongoTransactionError: Transaction already in progress`. RelKit's nested call joins by running on the
  caller's session without calling `transactional`, as decision 21 states (no savepoint; its failure fails the
  caller).

Standalone `mongo:8` (`results/0.7-mongo-standalone-*.json`): a plain write outside a transaction works; every
transaction, a commit included, fails with "This MongoDB deployment does not support retryable writes". This
confirms the proposed refusal to start on a standalone server (`RELKIT_DB_TRANSACTIONS_REQUIRED`): without it
the first write of every invocation would fail.

## 0.8 Embedded Postgres (PGlite)

Pass. `@mikro-orm/pglite` 7.2.13 (`PgliteDriver`) on `@electric-sql/pglite` 0.6.0, given a PGlite instance
created with `@electric-sql/pglite-pgvector` 0.1.1 (`driverOptions: { pglite }`). PGlite 0.6 ships pgvector as
that separate package, not as `@electric-sql/pglite/vector`; the plugin declares a peer of PGlite 0.6.1 while
`@mikro-orm/pglite` pins 0.6.0, and the pair still works, so RelKit pins both and moves them together.

`src/pglite.ts` (`results/0.8-pglite-*.json`), each on a fresh in-memory cluster:

| Runtime | Start (PGlite + vector + MikroORM + schema) | Ported tests | Vector column |
| --- | --- | --- | --- |
| Node 22.23.2 | 949 ms | 6 of 6 pass, 1.97 s for the suite's three databases | `vector(3)` column, HNSW index, nearest first |
| Node 24.22.2 | 860 ms | 6 of 6 pass, 1.95 s | Same |
| Bun 1.3.10 | 1,021 ms | 6 of 6 pass, 2.06 s | Same |

The vector column is declared with `columnType: "vector(3)"` (MikroORM has no vector type, as the design
found); the row with a null embedding comes last. At about 1 s per fresh cluster, RelKit's test database
starts one PGlite per test file and resets it between tests rather than starting one per test.
