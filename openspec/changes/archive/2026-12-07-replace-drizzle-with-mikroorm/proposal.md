# Replace @relkit/drizzle with a built-in database module on MikroORM

## Why

RelKit keeps its own query layer on top of Drizzle, and that layer is the weakest part of the database story:

- `Where<T>` is `Partial<Row<T>>`, so a filter is equality only: no `<`, `in` or `or`.
- The model API has no relations; a join needs a custom `defineModel` extension.
- `upsert` is select-then-write and documented as not atomic. Bulk work is a loop of single-row calls.
- Migrations come from a separate `drizzle.config.ts` and drizzle-kit.
- `transaction.ts` hand-manages `begin`, `commit` and a SQLite lock, and three dialect entry points each carry
  their own client code.

MikroORM 7 lets RelKit keep the same calls, replace the code behind them and inherit what it would otherwise
build. Drizzle is Core, so after 1.0 this replacement would need a major release. It has to land before 1.0.

The source is `plans/replace-drizzle-with-mikroorm.md` (2026-12-04). `design.md` carries all of
it, and says where it was changed to fit `docker-only-deploy-and-local-defaults`.

## What Changes

- **A two-day spike decides go or no-go** before any package work: port `examples/data-model` by hand. Proceed
  if Better Auth works on a RelKit-owned adapter and the reload budget holds. If Better Auth fails, this change
  stops: Drizzle stays and is exposed directly. The spike ran on 2026-12-05 and the result is go: every task
  met its pass bar (design decision 20, "Spike result").
- Add `relkit/database`: `defineEntity`, `defineView`, `defineDatabase`, `sql`, `raw`, and the types `Database`,
  `Row`, `Insert`, `Update`, `Page` and `Pagination`. `relkit/database/advanced` re-exports the rest of MikroORM's API as Labs. No application
  file names MikroORM or a driver package.
- Tables become entities. Relations, extra and replaced query methods (both in `extend`) and filters
  live on the entity. `defineModel` is removed.
- `defineDatabase({ entities })` replaces `defineDrizzleService`. It opens its connection from the `database`
  entry of `defineApp` that `docker-only-deploy-and-local-defaults` adds; the entry's function (`postgres()`,
  `sqlite()`) decides the driver.
- Query calls keep their names and arguments: `findOne`, `findMany` (default limit 100), `insert`, `update`,
  `upsert`, `delete`, `transaction`. `where`, `orderBy` and `populate` take MikroORM's formats. New on every
  repository: `count`, `findOneOrFail`, `insertMany`, `updateMany`, `deleteMany`. Raw SQL runs through
  ``database.query(sql`…`)``, with values sent as parameters. MikroORM's entity manager is not on `database`;
  `entityManager(database)` of `relkit/database/advanced` returns it, as Labs.
- `findMany` takes `page` and `perPage` in place of `limit` and `offset`, and then returns a page: the rows,
  `total`, `page`, `perPage`, `lastPage` and `nextPage`. `Entity.schema.page` is its schema, and `Entity.schema.page(rowSchema)` a page of another row shape. The typed client
  needs nothing new: `page` and `perPage` are ordinary input of a route.
- **BREAKING** Writes of one invocation commit together when the handler returns, and roll back when it throws,
  returns a declared error or is interrupted. Today each call outside `transaction` commits on its own. Each
  write runs in its own savepoint, so a caught constraint error undoes only that call. The response is sent
  after the commit, and a failed commit fails the invocation with `RELKIT_DB_COMMIT_FAILED`.
- `transaction: "per-call"` on a function keeps today's commit per write. It is the default for agent functions
  and streaming routes; `RELKIT_DB_LONG_TRANSACTION` names a transaction held too long.
- Event publishes and job triggers made in the handler follow that commit. On a Postgres entry that a
  database of the invocation uses, their rows are written through the invocation's transaction, which the
  publish opens when no write has; every other send is held in memory and sent after the commit, at most
  once. RelKit makes the run id, a UUIDv7, and
  passes it to the job service as its idempotency key.
- Every payload of an entity is read from `Entity.schema`: `User.schema.row`, `.insert`, `.update` and `.id`,
  with RelKit's `pick`, `omit`, `partial` and `extend`, and `with` for a populated relation. The types `Row`,
  `Insert` and `Update` name the same shapes. Each converts to JSON Schema for the OpenAPI document, request
  inference and tools. `context.database.zodSchemas` is removed.
- `upsert` is atomic and needs a unique key in `where`. `update` and `delete` keep today's rule: a unique key
  in `where`. An `undefined` filter value is dropped in a read and is an error in a write. The bulk methods
  and `database.query` skip change tracking, hooks, change counts and the audit trail.
- A handler that writes and then returns a declared error loses the write, like one that throws.
  `transaction: "per-call"`, on a function or an event function, keeps it.
- MikroORM is internal. RelKit's packages carry it and its drivers at one pinned version: a developer installs
  `@relkit/*` packages only. SQLite keeps using the runtime's built-in driver, so it needs no package: RelKit
  uses `@mikro-orm/sql`'s `SqliteDriver`, never `@mikro-orm/sqlite`, with a dialect from each runtime adapter.
  The application's `package.json` names only `relkit` for SQLite.
- A function called by another function joins the caller's transaction, in a savepoint.
- `relkit db migrate create | up | down | status [--database name]` replaces the drizzle-kit worker.
  Migrations are generated from the entity diff, one folder per database service, listed statically in
  `relkit build`. A server with a pending migration does not report ready. `drizzle.config.ts` is deleted.
  `relkit build` writes a migrate entry that runs without the CLI and holds a database lock, so two replicas
  can run it. The start entry of the image applies the migrations of `sqlite()` entries before the server
  starts; the `Dockerfile` does not change.
- Better Auth: RelKit owns the adapter. Auth entities are generated from the Better Auth config by
  `relkit add auth <plugin>`, `relkit auth generate` and `relkit remove auth <plugin>`, with fixed mapping rules
  and three guards for a skipped step.
- Telemetry: the `relkit.database.*` span names, the fixed label set and the redaction rules stay. Statement
  events, slow-query records, transaction spans and change counts are added, and the Inspector gets entities
  in the graph, a Database tab and a Database page.
- `@relkit/testing`, the Postgres outbox, `relkit add database`, the templates, their agent skills and the
  docs move to the new module.
- Databases in Core: SQLite, Postgres, MySQL and MongoDB. MongoDB is new: Drizzle does not support it. It
  has no savepoints, so a failed write fails the invocation there. MongoDB and its vector search are Core
  only if the spike's live MongoDB run passes; else they ship as Labs. It passed on 2026-12-05, so both are Core.
  `mysql()` is new too: this change adds it, in the new package `@relkit/mysql`, reading `MYSQL_URL`; the
  Docker change does not add it. CI
  gains a pgvector Postgres, MySQL 8.4, a MongoDB replica set and MongoDB with `mongot`, on every Tier 1
  runtime and every night, as the maturity page requires for Core. This grows the 1.0 criterion "Core is
  complete".
- Tests run on a database of the entry's kind, so a developer tests every table: in-memory SQLite, an
  embedded Postgres carried by `@relkit/testing`, or a fresh database on the `compose.yaml` service for MySQL
  and MongoDB.
- Vector search is Core, on Postgres and MongoDB: `t.vector`, a vector index and `findNearest`.
- **Labs, after the breaking release:** read replicas with
  `database: "read"`, views, filters, entity hooks, and an audit trail.
- **BREAKING** Remove `@relkit/drizzle` and its entry points `/sqlite`, `/pg`, `/mysql` and `/server`,
  `defineDrizzleService`, `defineModel`, `openSqliteDatabase` and its siblings, `relkit db migrate --config`,
  the `orm` option of `relkit add`, `context.database.zodSchemas`, the `./drizzle` export of `@relkit/postgres`,
  and the Drizzle patch that scaffolding carries.
- **BREAKING** `engines.node` rises from 22.13 to 22.17, which MikroORM 7 needs.
- No deprecation window, no `RELKIT_DEPRECATED_DRIZZLE` warning, no `relkit migrate` rule and no migration
  guide. The user decided this on 2026-12-04: RelKit is under heavy development and every API can change.
  Drizzle is removed in the same release; the changelog shows each before and after. The repository samples
  are rewritten by hand and keep their data and applied history.

## Capabilities

### New Capabilities

- `database-module`: entities, the database service, repositories and their methods, the session and
  transaction of an invocation, schemas from entities, drivers and runtime support.
- `database-migrations`: the `relkit db migrate` commands, history per database service, adoption of an
  existing schema, the build's migration list and readiness.
- `auth-entities`: auth entities generated from the Better Auth config, the mapping rules, the commands, the
  guards and the adapter.
- `vector-search`: the vector field, its index and `findNearest` on Postgres and MongoDB.
- `document-databases`: MongoDB as a `database` entry, in `@relkit/mongodb`.
- `read-replicas` (Labs): replicas of an entry and `database: "read"` on a function.
- `entity-views-filters-audit` (Labs): `defineView`, entity filters, entity hooks and the audit trail.

### Modified Capabilities

- `domain-services`: the database service replaces the Drizzle service; Better Auth uses RelKit's adapter.
- `function-runtime`: activation, the context's `database` and `databases`, and one session per invocation.
- `http-runtime`: readiness waits for the database service and for pending migrations.
- `public-authoring`: `defineDatabase`, `defineEntity` and `defineView` replace `defineDrizzleService` and
  `defineModel`; `connection` of `defineDatabase` is typed by the application's entries.
- `release-stability`: the database module replaces Drizzle in the Core tier assignment.
- `application-configuration`: the database service opens through `defineDatabase`, with no `client`;
  `mysql()` and `mongo()` read their own variables.
- `compiler-graph`: entities, views and databases are graph nodes; no ORM object is serialized.
- `cli-scaffolding`: `relkit add database --driver`, auth scaffolding, the migration commands; the Drizzle
  repair is removed.
- `observability`, `development-inspector`: database signals, attributes, redaction and the Inspector views.
- `jobs-events`: publishes and triggers made in a handler follow the database commit.
- `durable-postgres-backend`: event and run rows of a handler are written through its transaction on the same
  entry; the outbox needs no explicit call there.
- `jobs-provider-integrations`: RelKit makes the run id and passes it as the job service's idempotency key.
- `deployment-targets`: the development services cover MySQL, vector and document databases; the image test
  applies a migration.
- `acceptance-verification`, `developer-documentation`: follow the removal and the new names; every Core
  database runs in CI and every night.

## Impact

About 530 files mention Drizzle outside archived specs, 156 of them in `apps/docs`: `packages/drizzle` (3,004
source lines, deleted), `packages/better-auth` (eight files import `@relkit/drizzle/server`),
`packages/testing`, `packages/cli` (`db.ts`, scaffolding, build and check of service capabilities),
`integrations/packages/postgres` (the outbox and the producer write path), `examples/data-model`, `examples/commerce`,
`examples/auth-drizzle` (renamed `examples/auth`), `tests/core-app` and other repository tests, scripts, the
Inspector's graph files, diagnostic texts, the templates' agent skills, the docs, and the CI workflows
(`checks.yml`, `core-runtimes.yml`, `core-nightly.yml`, `scripts/ci-scope-table.ts`, the maturity scripts).
Design decision 18 lists every dependent. MikroORM's types
become part of `relkit/database`, so a MikroORM major release is a RelKit major release. MikroORM core has no
runtime dependency; its SQL layer brings Kysely and each driver a database client. `relkit` gains the core
and the SQL layer as dependencies, `@relkit/postgres` the Postgres driver and pgvector's types; `@relkit/mysql` and `@relkit/mongodb` are new
packages, both Core. `@relkit/testing` gains an embedded Postgres.

Database tables and data are not touched. Only source files change, plus one bookkeeping migration per
existing database.

**Depends on `docker-only-deploy-and-local-defaults`.** That change adds the `database` key of `defineApp`,
the entry functions `postgres()` and `sqlite()`, the `connection` prop, the selection rule, `relkit docker` with `compose.yaml`, and the
rule that a breaking change before 1.0 needs only a changelog entry. It also removes the Workers runtime, so
Workers is not a target here, removes `@relkit/effect-mq`, ships the pgvector image as the Postgres service
of `compose.yaml`, and starts the image with the start entry that this change extends. It must be archived first. These deltas waited for that, because they modify
requirements that only exist, or only take their final text, after it is archived. It was archived on
2026-12-05, and task 1.3 added them the same day:

- `release-stability`, "Core tier assignment": "Drizzle" becomes the database module on SQLite, Postgres,
  MySQL and MongoDB, with vector search.
- `application-configuration`, "The database service opens from the application": `defineDatabase`, and no
  `client` option.
- `application-configuration`, "Variable names come from the entry key": add `mysql()` (`MYSQL_URL`, a named
  entry `<KEY>_MYSQL_URL` then `MYSQL_URL`) and `mongo()` (`MONGO_URL`, likewise), and carry the Docker change's
  naming scenarios as archived: the key in upper snake case, and `providers` entries that take no prefix.
- `public-authoring`, "Feature connections are typed by the application's entries": "the Drizzle service"
  becomes "the database service".

`@relkit/effect-mq` is not in this change: the Docker change removes it, with the spec deltas that name it.

The `cli-scaffolding` requirement "Supported non-interactive options" is modified by
`separate-release-readiness-performance`; nothing here changes it.
