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
