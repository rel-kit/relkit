# RELKIT-ADR-010: A built-in database module on MikroORM

- Status: Accepted for implementation
- Date: 2026-12-05
- Owner: RelKit maintainers
- Specification: `openspec/changes/archive/2026-12-07-replace-drizzle-with-mikroorm`
- Supersedes: `@relkit/drizzle`, `defineDrizzleService` and `defineModel`

## Context

RelKit keeps its own query layer on top of Drizzle, and it is the weakest part
of the database story. A filter is equality only, the model API has no
relations, `upsert` is select-then-write and not atomic, bulk work is a loop of
single-row calls, migrations need a separate `drizzle.config.ts` and
drizzle-kit, and `transaction.ts` hand-manages `begin`, `commit` and a SQLite
lock across three dialect entry points. Drizzle is Core, so replacing it after
1.0 would need a major release.

## Options

1. Keep `@relkit/drizzle` and grow the query layer: operators, relations,
   atomic upserts, bulk writes and a migrator, all RelKit-owned.
2. Drop the query layer and expose Drizzle directly.
3. Replace Drizzle with a RelKit module built on MikroORM 7, keeping the
   repository calls and inheriting relations, operators, unit-of-work
   transactions, savepoints and a schema-diff migrator.

## Decision

Choose option 3. `relkit/database` adds `defineEntity`, `defineDatabase`,
`defineView`, `sql`, `raw` and the types `Database`, `Row`, `Insert`,
`Update`, `Page` and `Pagination`; `relkit db migrate` replaces drizzle-kit.
Tables become entities, `defineDatabase({ entities })` replaces
`defineDrizzleService` and opens from the `database` entry of `defineApp`, and
query calls keep their names and arguments. Writes of one invocation commit
together, with a savepoint per write. SQLite, Postgres, MySQL and MongoDB are
Core, with vector search on Postgres and MongoDB; `relkit/database/advanced`,
read replicas, views, filters, hooks and the audit trail are Labs.

MikroORM is internal: RelKit's packages carry it and its drivers at one pinned
version, SQLite runs on the runtime's built-in driver through
`@mikro-orm/sql`'s `SqliteDriver`, and no application file names MikroORM or a
driver package. `@relkit/drizzle` is removed in the same release, with no
deprecation window, migrate rule or guide; the changelog shows each before and
after.

The decision was conditional on a two-day spike, which ended in a go on
2026-12-05 (macOS arm64, MikroORM 7.2.13):

- Better Auth signed up, signed in and kept a session on a RelKit-owned
  adapter, with the organization plugin, on SQLite and Postgres.
- Dev-loop reload p95 with 100 functions and 30 entities: 842 ms against a
  1 s budget (736 ms without entities).
- Peak memory `relkit check` adds to the project's `tsc`: +207.7 MiB against
  a +260 MiB budget.
- Readers' p95 beside 100 writes with a savepoint per write: 0.995× the run
  without savepoints, against a 1.2× bar.
- `update` and `delete` medians against today's Drizzle service, at most 2×:
  SQLite 1.02× and 0.71×, Postgres 1.81× and 0.97×.
- A live MongoDB replica set, PGlite with a vector column, and both SQLite
  dialects on Bun 1.3.10, Node 22 and Node 24 passed, so MongoDB stays Core
  and Postgres applications test on an embedded Postgres.

## Consequences

- Filters, relations, atomic upserts, bulk methods, pagination and migrations
  come from one maintained library instead of RelKit-owned code.
- A handler's writes become atomic; per-call commits need
  `transaction: "per-call"`, and publishes and triggers follow the commit.
- MikroORM's types become part of `relkit/database`, so a MikroORM major
  release is a RelKit major release.
- `engines.node` rises from 22.13 to 22.17.
- Database tables and data are not touched; each existing database gets one
  bookkeeping migration.

## Follow-up / actions

Phases 2 to 8 of the change are one breaking release before 1.0. Postgres
`update` sits close to its bar and task 2.3 makes it one statement. CI gains
pgvector Postgres, MySQL 8.4 and MongoDB jobs on every Tier 1 runtime.

## Later change

`stabilize-database-and-release-1-0` (task 3.7, design D12) removed `relkit/database/advanced`,
with `entityManager` and `orm`: no entry point of RelKit hands out MikroORM's API or names its
types, so a MikroORM release, a major included, ships in an ordinary RelKit release. Joins,
grouping and aggregates moved to `queryBuilder` of `relkit/database` (D13), which applies filters
and is read-only; `database.query` with `sql` covers the rest.

## References

- `openspec/changes/archive/2026-12-07-replace-drizzle-with-mikroorm/proposal.md` and `design.md`
  (decision 19, Core and Labs; decision 20, "Spike result").
- `openspec/changes/archive/2026-12-07-replace-drizzle-with-mikroorm/evidence/spike/README.md` —
  each spike run and its output.
- `openspec/changes/archive/2026-12-05-docker-only-deploy-and-local-defaults/` —
  the change that adds the `database` entry this module opens from.
