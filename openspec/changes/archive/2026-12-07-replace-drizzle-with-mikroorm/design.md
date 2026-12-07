# Design

## Source

This design carries `plans/replace-drizzle-with-mikroorm.md` (2026-12-04) in full. The RelKit-side
API is proposed. Claims about MikroORM, pgvector, MongoDB and Better Auth come from running their packages or
from their documentation on 2026-12-04; the Evidence section lists each check and what is still untested.

These things differ from the plan, each for a stated reason:

- It is written on top of `docker-only-deploy-and-local-defaults`, which changes the config, removes Workers
  and removes the local recipes. Section "Alignment with the Docker change" lists every point.
- The user decided on 2026-12-04 that Drizzle is removed in the same release, with no deprecation window, no
  migration rule and no guide.
- Publishes and triggers follow the commit in the Core release, not later in Labs (decision 5), and the
  generated auth entities live in the database service (decision 10, confirmed by the user).
- Six answers of the user on 2026-12-04, listed under "Decided": MikroORM is internal to RelKit's packages,
  nested calls join the caller, and `zodSchemas` is removed, among them.
- Five more answers of the user on 2026-12-04: `override` is folded into `extend` (decision 2), vector
  search is Core, not Labs (decisions 12 and 19), entity payloads are read from `Entity.schema` (decision 7),
  `database.query` replaces `database.em` (decision 4), and `findMany` takes `page` and `perPage`
  (decision 4).
- A review on 2026-12-04, with fixes the user asked for: a savepoint per write, rollback on interruption, a
  failed commit fails the invocation, `transaction: "per-call"` for long work (decision 5); a migrate entry in
  the build and SQLite migrations on start (decisions 9 and 15); CI jobs for every Core database
  (decision 22); JSON Schema from entity schemas (decision 7); the upsert key rule and what bulk methods skip
  (decision 4). The user confirmed its three recommendations the same day: remove `@relkit/effect-mq`
  (decision 23), the SQLite driver (decision 1) and events after the commit (decision 5). They are under
  "Decided".
- A second review on 2026-12-04, which the user had applied in full. It adds: a unique key for `update` and
  `delete`, and one rule for `undefined` in a filter (decision 4); a publish on the invocation's Postgres
  entry is a write, the MongoDB rule without savepoints, and `transaction` on event functions (decision 5);
  pool size (decision 6); dates in entity schemas (decision 7); a lock for the migrator and the start entry
  (decision 9); more auth mapping rules and the session of an auth request (decision 10); the pgvector
  version check (decision 12); pass bars and fallbacks for the spike (decision 20); and samples that move in
  the task that needs them (decision 20). `@relkit/effect-mq` is now removed by the Docker change.
- The Docker change no longer adds `mysql()` or `@relkit/mysql`. This change adds both, once, on MikroORM
  (decisions 1 and 15).

## Context

Read from the code on 2026-12-04. Nothing was built for this design beyond the plan's own runs.

- `packages/drizzle/src` is 3,004 lines. Most of it is the code MikroORM replaces: `owner.ts`, `service.ts`,
  `transaction.ts`, `activation.ts`, `metadata.ts`, `model.ts`, `operations*.ts`, `native-leases.ts`, and three
  client folders for SQLite, Postgres and MySQL.
- `Where<T>` is `Partial<Row<T>>`. `findMany` orders by one field. `upsert` is documented as "not an atomic SQL
  upsert".
- `@relkit/drizzle` depends on `effect` and `zod` directly. The core package `relkit` lists `zod` as an
  optional peer only.
- `packages/better-auth` imports `@relkit/drizzle/server` in eight files: `drizzleRuntimeOf`, `withDrizzleWork`,
  `withDrizzleSqliteWork`, `nativeCall`, `drizzleInstrumentationOf`, `inheritNativeLeases`.
- `packages/cli/src/commands/db.ts` runs drizzle-kit in a worker and owns `RELKIT_DB_CONFIG`,
  `RELKIT_DB_DEPENDENCY`, `RELKIT_DB_HISTORY` and `RELKIT_DB_MIGRATE_FAILED`. `RELKIT_AUTH_SCHEMA_MISMATCH`
  exists in `packages/better-auth`.
- `packages/drizzle/src/operation-tracing.ts` holds a fixed label set: `database.acquire`, `close`, `findOne`,
  `findMany`, `insert`, `update`, `upsert`, `delete`, `transaction` and `extension`.
- The Postgres jobs and events backend keeps its tables in the application's schema by default:
  `"public"."relkit_job_runs"` and five more (`integrations/packages/postgres/src/schema.ts`). Drizzle's
  migration log is `drizzle.__drizzle_migrations`. An entity diff must not see either as a table to drop.
- `@relkit/postgres` writes and reads those tables through `@effect/sql-pg`
  (`integrations/packages/postgres/src/runtime/database.ts`), a client and pool of its own. Only the opt-in
  `outbox(tx)` (`src/drizzle/outbox.ts`) writes through the application's Drizzle transaction.
- `@relkit/effect-mq` (Labs) uses `DrizzleJobStore` from `effect-mq/drizzle-postgres` as its only Postgres store
  (`integrations/packages/effect-mq/src/postgres.ts`), and its `package.json` pins `drizzle-orm` with the
  Drizzle patch. The Docker change removes the package (its task 6.13), so this change starts without it.
- `findOne`, `update` and `delete` take a complete primary or unique key today, and reject `null` and
  `undefined` in it (`selector` in `packages/drizzle/src/operations.utils.ts`).
- About 530 files outside archived specs mention Drizzle, 156 of them in `apps/docs`.
- `engines.node` is `>=22.13.0` in `relkit`, the CLI and `@relkit/drizzle`.
- `packages/testing` installs `activateDrizzleTestServices` as the default `services` of
  `createTestApplication`.
- The generated `Relkit.DatabaseContexts` interface keys database contexts by kind
  (`packages/relkit/src/functions/function-context.types.ts`).
- SQLite today needs no driver package: `bun:sqlite` on Bun and `node:sqlite` on Node. MikroORM's SQLite
  package, `@mikro-orm/sqlite` 7.2.13, has `better-sqlite3` 13.2.0 as a hard dependency, a native addon
  (`npm view`). `@mikro-orm/sql` 7.2 ships a generic `SqliteDriver` and a `NodeSqliteDialect` on `node:sqlite`
  with no native dependency (MikroORM's "Usage with SQLite" page, "Using node:sqlite"; the 7.0 release post,
  "Pluggable SQLite dialects").
- `bun:` and `node:` imports may live only in the runtime adapters `relkit/runtime/bun` and
  `relkit/runtime/node`, outside the CLI, the creator, testing and the Inspector. A check enforces it.
- CI starts one database service, `postgres:16-alpine`, in `checks.yml` and `core-runtimes.yml`. It has no
  pgvector, MySQL or MongoDB. The maturity page requires a test on Bun, Node 22 and Node 24 for each Core
  feature, run every night (`scripts/maturity-features.ts`, `scripts/maturity-coverage-table.ts`).
- The maturity page allows no new feature area before 1.0 unless an approved OpenSpec change lists it. This
  change lists them (decision 19).

## Goals / Non-Goals

Goals: one database module imported only from `relkit/database`; the same call style and method names; real
operators, relations, bulk methods and an atomic upsert; migrations from the entity diff; auth entities from
the Better Auth config; telemetry parity first, then statement and change detail; less code to own; the
removal done before 1.0.

Non-goals: keeping Drizzle beside MikroORM; a `relkit migrate` rule or a migration guide; a transaction across
two databases; calling an embedding model inside a write; running migrations at startup; the Workers runtime;
moving telemetry exporters; changing how jobs and events are stored.

## Why change

| Today with `@relkit/drizzle` | With MikroORM |
| --- | --- |
| `Where<T>` is `Partial<Row<T>>`: equality only, no `<`, `in`, `or` | Full operators (`$gte`, `$in`, `$or`) and filters on related entities |
| No relations in the model API; joins need a custom `defineModel` extension | `belongsTo` / `hasMany` on the entity, loaded with `populate` |
| `upsert` is select-then-write and documented as not atomic | Native upsert |
| One row per call; bulk work is a loop | `insertMany`, `updateMany` and `deleteMany` each run as one statement |
| Migrations come from a separate `drizzle.config.ts` and drizzle-kit | Migrations generated from an entity diff, per database |
| `transaction.ts` hand-manages `begin`/`commit` and a SQLite lock | Transactions owned by the ORM, one per invocation |
| Three dialect entry points (`/sqlite`, `/pg`, `/mysql`) with their own client code | One entry function per database; MikroORM owns the clients |
| Several SQL databases work through `dependencies.databases`; the default needs `default: true` on one service | The same shape, plus MongoDB and migrations per database |
| No replicas, views, or lifecycle hooks | Read replicas, virtual and view entities, entity and transaction events |

**Benefits for RelKit itself**

- **Less code to own.** Most of the 3,004 lines of `packages/drizzle` is operations, model, lease and
  transaction code that MikroORM replaces.
- **Same style.** MikroORM's `defineEntity` reads like `defineFunction` and `defineCache`, so entities fit the
  descriptor model and the app graph.
- **Fits the zero-dependency goal.** `@mikro-orm/core` has no runtime dependencies in v7.
- **One source of truth for shapes.** Insert and row schemas derive from the entity.

**Benefits for application developers**

- Entities, relations and migrations from one definition, imported only from `relkit/database`.
- Queries that cover real cases without dropping to custom extensions.
- Database behaviour declared on the function (`database: "read"`), which RelKit can check.

## Alignment with the Docker change

`docker-only-deploy-and-local-defaults` is decided and lands first, as `0.13.0`. Where the plan and that change
disagree, this table says what this change does.

| Topic | The plan | The Docker change | Here |
| --- | --- | --- | --- |
| Config key | `databases: { main: postgres({ url }) }` | `database: { main: postgres() }` | `database`. `context.databases` and `dependencies.databases` keep their names; they name services, not entries |
| Where the connection is written | `connection: ({ env }) => ({ url: env.DATABASE_URL })` on the service, and also "named bindings" in the config | The service opens from its entry; `connection` is the name of an entry | `defineDatabase({ entities })`, with `connection: "main"` to pick another entry. No connection code in a service file |
| Driver | `driver: "postgres"` on the service | The entry's function | The entry's function. `--driver` stays as the flag of `relkit add database` |
| `client`, `dispose` | Go away | `client` stays as an option of the Drizzle service | Gone. MikroORM owns the clients |
| Variable names | `binding.secret("MAIN_DATABASE_URL")` | From the entry key: `DATABASE_URL`, `MAIN_DATABASE_URL` | From the entry key. `mongo()` reads `MONGO_URL` |
| Missing connection | Not stated | `RELKIT_PROVIDER_ENV_MISSING`, in development and production; `RELKIT_POSTGRES_URL` is removed | The same error |
| Deprecation | One release with `RELKIT_DEPRECATED_DRIZZLE`, a migrate rule and a guide | None before 1.0; a changelog entry | None. Decided by the user |
| Removal | One minor release later | | The same release |
| Workers | A spike item | The runtime is deleted | Dropped from the spike, the risks and the evidence |
| MongoDB in development | "RelKit's Docker recipe" with `atlas-local` | Recipes are deleted; `relkit docker` writes `compose.yaml` | A `mongo` service in `compose.yaml` |
| pgvector in development | Not stated | The Postgres service of `compose.yaml` is the pgvector image from its first release | Nothing to change when a vector field is added |
| Container start | Not stated | The image starts with `server/start.js`, which starts the server | The start entry applies the migrations of `sqlite()` entries first; the `Dockerfile` does not change |
| `@relkit/effect-mq` | Not stated | Removed there, with `effectMq()` | Not in this change; only the Drizzle patch is left to delete |
| Migrations in production | `relkit db migrate up` | Run from the image's build stage; never at startup | The same, and the server is not ready while one is pending |
| Tests | Tables from entities in in-memory SQLite | Fakes built on `relkit/providers-local`; no services | A test database of the same kind as the entry: in-memory SQLite or an embedded Postgres, with no service; MySQL and MongoDB use the `compose.yaml` service |
| Durable events | `outbox(database)` | Durable events use a Postgres `database` entry | An event on the same entry is written in the invocation's transaction |
| Picker of the outbox | `profile` | `profile` is renamed `connection` | `connection` |
| Span attribute for replicas | `relkit.database.connection`: `read` or `write` | `connection` means a named entry | `relkit.database.target`: `primary` or `replica` |
| `relkit.database.profile` | `main`, `billing` | The entry key is the profile name | The entry key |
| Core list | | "Drizzle" is Core | The database module on SQLite, Postgres, MySQL and MongoDB (deferred delta) |
| `mysql()` | The driver comes last; maybe not Core | Not added | Added here, once, on MikroORM: `mysql()` in the new package `@relkit/mysql`, reading `MYSQL_URL`, Core, in phase 7 |
| Driver packages | Optional peers the application installs | | Carried by RelKit's own packages; the application never names `@mikro-orm/*` |

Edits made to the Docker change so the two agree are listed at the end of this file.

## Decisions

### 1. Module layout

Everything is imported from `relkit/database`; no application file names MikroORM or a driver package. RelKit
owns the connection lifecycle and the per-invocation session, and passes queries straight through to MikroORM.

| Path | Contents |
| --- | --- |
| `relkit/database` | `defineEntity`, `defineView`, `defineDatabase`, `sql`, `raw`, and the types `Database`, `Row`, `Insert`, `Update`, `Page`, `Pagination` |
| `relkit/database/advanced` | `entityManager(database)` and the rest of MikroORM's API, re-exported and marked Labs |
| MikroORM and its drivers | Dependencies of RelKit's own packages, pinned by RelKit; never installed, named or imported by an application |

RelKit is the reference and the manager for MikroORM: a developer installs and reads about RelKit packages
only. Each entry function comes from the RelKit package that carries its driver:

| Entry | Package | Carries |
| --- | --- | --- |
| `sqlite()` | `relkit/database` | MikroORM core and its SQL layer, `@mikro-orm/sql`, with its generic `SqliteDriver`; SQLite itself is the runtime's built-in driver, `bun:sqlite` on Bun and `node:sqlite` on Node |
| `postgres()` | `@relkit/postgres` | MikroORM's Postgres driver |
| `mysql()` | `@relkit/mysql` | MikroORM's MySQL driver |
| `mongo()` | `@relkit/mongodb` | MikroORM's MongoDB driver |

`relkit add database --driver <name>` installs that RelKit package and nothing else.

**Nothing to install for SQLite.** `relkit` itself depends on `@mikro-orm/core`, `@mikro-orm/sql` and `kysely`
at pinned versions, so they come in with it. `node:sqlite` and `bun:sqlite` are built into the runtime, so
there is no native addon and nothing to compile. A SQLite application's `package.json` names only `relkit`. The application's manifest
never lists `@mikro-orm/*`. RelKit pins one MikroORM version across its packages, so one copy of the core
loads. No SQLite package is installed, as today.

**SQLite driver** (decided by the user on 2026-12-04). RelKit depends on `@mikro-orm/sql` only and never on
`@mikro-orm/sqlite`, which brings `better-sqlite3`. `@mikro-orm/sql` 7.2 has a generic `SqliteDriver` that takes
a Kysely SQLite dialect:

| Runtime | Dialect | Provided by |
| --- | --- | --- |
| Node | MikroORM's `NodeSqliteDialect` on `node:sqlite` | `relkit/runtime/node` |
| Bun | A small RelKit-owned Kysely SQLite dialect on `bun:sqlite` | `relkit/runtime/bun` |

`relkit/database` imports neither. The runtime adapter hands its dialect to `relkit/database`, so the enforced
rule on `bun:` and `node:` imports holds. A `bun:sqlite` statement has no `reader` property, which Kysely uses
to tell a query that returns rows from one that does not; the Bun dialect sets it from the statement's column
count (`statement.columnNames.length > 0`), which covers `returning` and `pragma` without parsing SQL. Spike
task 0.4 proved both dialects, rows, no rows, a commit, a rollback and a savepoint on each, on Bun, Node 22
and Node 24 (evidence `spike/README.md`, 0.4).

RelKit opens one connection per `sqlite()` entry per process and sets `pragma busy_timeout` on it (spike
task 0.5). Within a process, Kysely's SQLite driver queues every query on that connection, so a second
invocation waits for the first one's transaction, reads included. A second process on the same file, such as
`relkit db migrate up` beside a running server, waits up to the timeout and then writes. Two connections to one
file in one process must never be opened: the synchronous driver's busy wait blocks the event loop the first
transaction needs to commit, and the second fails with `database is locked`.

### 2. Entities

An entity holds its fields, its relations, and any extra or replaced query methods. There is no separate
`defineModel` and no `override`.

```ts
import { defineEntity } from "relkit/database";

export const User = defineEntity("User", (t) => ({
  id: t.id(),
  email: t.string().unique(),
  active: t.boolean().default(true),
  memberships: () => t.hasMany(Membership, "user"),
  ...t.timestamps(),
}), {
  extend: (repo) => ({
    // a new name adds a method
    byEmailDomain: (domain: string) =>
      repo.findMany({ where: { email: { $like: `%@${domain}` } } }),
    deactivate: (id: number) =>
      repo.update({ where: { id }, data: { active: false } }),
    // the name of a built-in method replaces it; `repo.findOne` is the built-in
    findOne: async (args) => {
      const user = await repo.findOne(args);
      return user?.active === false ? null : user;
    },
  }),
});

export const Membership = defineEntity("Membership", (t) => ({
  id: t.id(),
  organizationId: t.string().index(),
  role: t.enum(["member", "admin"]).default("member"),
  user: () => t.belongsTo(User),
  ...t.timestamps(),
}));
```

Five rules come from type-checking this shape:

- Relations need the `() =>` in front. Without it, two entities that reference each other fail to type-check.
- `extend` must be a callback that receives the typed repository. In today's object form,
  `({ repo }, domain) => ...`, TypeScript cannot infer `repo` and it becomes untyped.
- `extend` is the one place to add a method and to replace one. A returned key that names a built-in method,
  such as `findOne` or `insert`, replaces it and must keep its arguments and its result. Any other key adds a
  method.
- `repo` is always the built-in repository. A replacement reaches the method it replaces with
  `repo.findOne(args)`, so it cannot call itself. An added method that calls `repo.update` gets the built-in
  `update`, not a replacement; callers of `database.users` get the replacements.
- An extra method sees its own repository only. Logic that spans entities belongs in a function.

The user decided on 2026-12-04 to fold the plan's separate `override: { findOne: ({ args, base }) => ... }`
into `extend`. A sketch of the merged shape was type-checked that day on TypeScript 5.9.3 and 7.0.2: `args` of
a replacement is inferred, the replaced and added methods are typed on the repository, and a replacement with
another signature is an error. It was checked against a sketch of the repository types, not against MikroORM's.

Entity files live beneath the database service that registers them:
`src/services/database/entities/user.entity.ts`. The naming rule is added to `konsistent.json`. Entities are
registered by name in `defineDatabase`; nothing is discovered by scanning a folder, so `relkit build` needs no
file search.

### 3. Database service

Entities are registered by name, like `schema` today. The key becomes the property on `database`.

```ts
// src/services/database/service.ts
import { defineDatabase } from "relkit/database";

export default defineDatabase({
  entities: { users: User, memberships: Membership },
  default: true,
});
```

| Option | Meaning |
| --- | --- |
| `entities` | Map of name to entity or view; required and not empty |
| `connection` | Name of the `database` entry to use; without it the selection rule of the Docker change applies |
| `default`, `id` | As today: `default: true` makes this service `context.database` and the Better Auth database |
| `extend` | Extra or replaced methods for entities the application does not own, such as the generated auth entities; the same callback form and rules as on an entity |

The entry's function decides the driver: `postgres()`, `sqlite()`, `mysql()`, `mongo()`. A service whose entry
is missing fails `relkit check` with `RELKIT_APP_STORE_REQUIRED`, as every other feature does.

### 4. Queries in a function

The existing names stay: `context.database` for the default service and `context.databases.<name>` for declared
ones, with one repository per entity.

```ts
defineFunction({
  database: "write",                               // or "read" for replicas (Labs)
  dependencies: { databases: { main, billing } },
  handler: async ({ orderId }, { databases }) => {
    const order = await databases.main.orders.findOne({ where: { id: orderId } });
    if (order === null) return new OrderNotFound({ orderId });

    await databases.main.orders.update({ where: { id: orderId }, data: { status: "shipped" } });
    await databases.billing.invoices.insert({ data: { orderId, totalCents: order.totalCents } });
  },
});
```

| Method | Returns | Underneath |
| --- | --- | --- |
| `findOne({ where, populate })` | Row or `null` | One MikroORM `findOne` |
| `findMany({ where, orderBy, limit, offset, populate })` | Rows; default limit 100 | One MikroORM `find` |
| `findMany({ where, orderBy, populate, page, perPage })` | A page: the rows and the total | The same `find`, and one count |
| `insert({ data })` | The inserted row with its id | Create and write immediately |
| `update({ where, data })` | The updated row or `null` | Load, assign, write |
| `upsert({ where, create, update })` | The row | MikroORM's native upsert, which is atomic: one insert with an `on conflict` clause on the `where` keys |
| `delete({ where })` | The deleted row or `null` | Load and remove |
| `transaction(async (tx) => ...)` | The callback's result | An inner transaction with the same repositories on `tx` |

New methods on every repository: `count`, `findOneOrFail`, `insertMany`, `updateMany`, `deleteMany`.

**Upsert needs a unique key.** An atomic upsert is one `insert … on conflict` statement, so the fields of
`where` must be the primary key or one unique constraint or unique index of the entity. The type of `where`
is built from the entity's unique keys, so any other `where` is a type error; the call at run time also fails
with `RELKIT_DB_UPSERT_KEY`, naming the entity and the fields. There is no select-then-write fallback.
Spike task 0.1 ran it as `insert … on conflict (<where>) do update set <update>`: an `update` that differs
from `create` works on SQLite, Postgres and MySQL. MySQL's `on duplicate key update` names no conflict target
and acts on whichever unique index conflicts, the primary key included: when `create` also held another
row's primary key, MySQL updated that other row with no error, where SQLite and Postgres failed. Decided by the
lead under the owner's delegation, 2026-12-05, to revisit: on a `mysql()` entry `upsert` also fails with
`RELKIT_DB_UPSERT_KEY` at run time when `create` sets a primary or unique column outside the `where` key, so
the statement can only conflict on that key.

**Update and delete need a unique key too.** Today `update` and `delete` take a complete primary or unique
key, so they change one known row. That stays: any other `where` is a type error and fails at run time with
`RELKIT_DB_WRITE_KEY`. Without the rule, `update({ where: { status: "open" } })` would change whichever row the
database returns first. Changes to many rows go through `updateMany` and `deleteMany`. `findOne` takes any
`where` and returns the first match.

**`undefined` in a filter.** One rule, which RelKit applies itself and does not leave to MikroORM's default.
In the `where` of `findOne`, `findMany` and `count`, a key whose value is `undefined` is dropped, and `null`
means `is null`; so `where: { status }` with an optional `status` returns rows of every status. In the
`where` of a write an `undefined` value fails before any statement runs: with the key error on `update`,
`delete` and `upsert`, and with `RELKIT_DB_FILTER_UNDEFINED` on `updateMany` and `deleteMany`. Dropping the key
there would turn `deleteMany({ where: { organizationId } })` into a delete of every row.

**Bulk methods and raw SQL bypass change tracking.** `insertMany`, `updateMany`, `deleteMany` and
`database.query` each run one statement directly, outside MikroORM's unit of work. They fire no entity hooks,
add no change counts to the write's record, and write no audit entry. Their span records the statement and the
number of rows the database reports. The docs say so beside each method. Because they go around the
session, RelKit clears the rows the session has loaded after each of them, so a later read in the same
invocation returns the database's current values.

RelKit owns the method names. The contents of `where`, `orderBy` and `populate` are MikroORM's own formats,
passed through unchanged, so its documentation applies to them. RelKit's docs list the methods and say so.

**Pagination.** `findMany` takes `page` and `perPage` in place of `limit` and `offset`, and then returns a
page instead of rows. There is no separate paging method.

```ts
const listOrders = defineFunction({
  input: z.object({
    status: z.string().optional(),
    page: z.number().int().min(1).default(1),
    perPage: z.number().int().min(1).max(100).optional(),
  }),
  output: Order.schema.page,
  handler: ({ status, page, perPage }, { database }) =>
    database.orders.findMany({ where: { status }, orderBy: { createdAt: "desc" }, page, perPage }),
});
// { rows, total, page, perPage, lastPage, nextPage }
```

A function that fixes the page size leaves `perPage` out of its input and passes `perPage: 20` itself.

- `perPage` defaults to 20 and cannot exceed 100. `page` starts at 1.
- `total` counts every row the `where` selects, with one count statement on the same `findMany` span.
  `nextPage` is `null` on the last page. A page past the end returns no rows and the real `total`.
- `page` together with `limit` or `offset`, and `perPage` without `page`, are type errors.
- `page` must be a number. When the input's `page` is optional and has no default, the result is typed as a
  page or rows, so the function's `output` does not type-check until the input has a default.
- Every entity and view repository has it. A method added in `extend` takes the two props with the
  `Pagination` type and passes them on. `findNearest` takes `limit` only.

```ts
extend: (repo) => ({
  open: (pagination: Pagination) => repo.findMany({ where: { status: "open" }, ...pagination }),
}),
```

The typed client needs nothing new: `page` and `perPage` are ordinary input, and the page is ordinary output.

```tsx
const { data } = useRoute(api.orders.listOrders, { input: { status: "open", page: 3, perPage: 20 } });
data.rows; data.total; data.lastPage;

const feed = useInfiniteRoute(api.orders.listOrders, {
  initialPageParam: 1,
  input: (page) => ({ status: "open", page }),
  getNextPageParam: (last) => last.nextPage ?? undefined,
});
```

The user proposed this shape on 2026-12-04, in place of a separate paging method and of filters and sorting
chosen by the client. It follows Laravel's `paginate`: the client sends a page number, and the server returns
the rows with the total. A sketch was type-checked that day on TypeScript 5.9.3 and 7.0.2: `findMany` returns
a page with `page` and rows without it, the two type errors above hold, an added method passes the props on,
and `findMany` can still be replaced in `extend`.

**Not yet tested**: MikroORM's count beside its `find` on each of the four databases, and that a GET route
passes `?page=3` to the input schema as a number (task 2.11).

For raw SQL, `database.query` takes a statement built with `sql`:

```ts
import { sql } from "relkit/database";

const rows = await database.query<{ status: string; n: number }>(sql`
  select status, count(*) as n from orders where created_at >= ${since} group by status`);
```

Each `${value}` is sent as a parameter and never joined into the text; `raw(text)` inserts trusted text, such
as a table name. The statement runs in the invocation's transaction when one is open, and as `tx.query` inside
`transaction`. `query` is on SQL databases only: a database whose entry is `mongo()` has none.

The user decided on 2026-12-04 that Core does not show MikroORM's entity manager, so the plan's `database.em`
is removed. `em` is MikroORM's name for the session of one invocation: its connection, its transaction and the
rows it has loaded. For the query builder, or anything else of MikroORM, `entityManager(database)` from
`relkit/database/advanced` returns that session, as Labs.

```ts
import { entityManager } from "relkit/database/advanced";

const em = entityManager(database);   // MikroORM's session of this invocation: the query builder and the rest
```

**Not yet tested**: that MikroORM's `execute` takes a `sql` statement with its parameters. If it does not,
RelKit's `sql` builds the text and the parameter list itself (task 2.7).

### 5. Lifecycle rules

1. The connection is opened lazily on first use, as today, and closed after admitted work drains. The
   readiness check of pending migrations (decision 9) is a first use: a server opens the connection while it
   starts, to read the migration log.
2. Each invocation gets its own session per declared database, and the repositories are bound to it. A
   function called by another function in the same process joins the caller's transaction, inside a savepoint.
3. A write method runs immediately. The first write opens a transaction on that database. Each repository write
   then runs in its own savepoint inside that transaction, on a SQL database. MongoDB has no savepoints
   (decision 21).
4. When the handler returns a value, each open transaction commits. The response is sent only after the
   commit.
5. When the handler throws or returns a declared error, each open transaction rolls back. So does an
   interruption: a timeout, a client that aborts the request, or shutdown past its grace period.
6. A commit that fails after the handler returned fails the invocation with `RELKIT_DB_COMMIT_FAILED`. The
   caller receives that error, not the handler's value, and held publishes and triggers are dropped (rule 10).
7. Rows returned by queries are results, not live objects: assigning to one does not save. Changes go through
   `update`. A read after a bulk method or `database.query` returns current values (decision 4). Code that uses the entity manager of `relkit/database/advanced` follows MikroORM's rules and
   flushes itself.
8. A `"read"` function uses replicas and rejects write methods (Labs).
9. There is no transaction across two databases. An invocation that writes to two is flagged with a
   diagnostic naming the risk.
10. An event published or a job triggered in the handler leaves the process after the commit, and is dropped
    on rollback. When it is stored in a Postgres entry that a database of the invocation uses, its row is
    written in that transaction instead, and the publish or trigger opens the transaction when no write has.
11. A function with `transaction: "per-call"` opens no invocation transaction: each write commits on its own,
    as today. It is the default for agent functions and streaming routes. `defineEventFunction` takes the
    same option.

**A declared error undoes the writes** (rule 5). Today a handler can write a row, such as a failed sign-in
or a declined payment, and then return a declared error: the row stays. Now it is rolled back. A function or
an event function that must keep such a row sets `transaction: "per-call"`. The changelog and the docs say
so beside the commit change.

**A caught error undoes one call** (rule 3). On Postgres, a failed statement aborts the whole transaction, and
every later statement fails until it rolls back. Today each call commits on its own, so a handler can catch a
duplicate-key error and go on. Running each repository write in its own savepoint keeps that working: the
failed call is undone back to its savepoint, and the handler's other writes stay. The cost is two extra
statements per write, `savepoint` and `release`; spike task 0.5 measured it at about 0.04 to 0.05 ms per write
on SQLite and 1.0 ms on a local Postgres 16.
`database.query` and the bulk methods get the same savepoint. Postgres also keeps only 64 subtransactions of
a transaction in its fast cache; past that, other sessions' reads slow down. So task 0.5 also runs 100 writes
in one invocation beside concurrent readers, against the user's bar of at most 1.2 times the readers' p95
without savepoints. It measured 0.995 (0.767 ms against 0.771 ms), so the savepoint per write stays. On MongoDB there are no savepoints: a failed write
aborts the transaction and fails the invocation (decision 21).

**Long work** (rule 11). A transaction held while a handler waits on a model, an HTTP call or a stream keeps
row locks on Postgres and MySQL and the only write lock on SQLite. Agent functions and streaming routes
therefore default to `transaction: "per-call"`. Any function can set it:

```ts
defineFunction({ transaction: "per-call", handler: async (input, { database }) => { /* each write commits */ } });
```

`transaction: "invocation"` is the default for every other function. An explicit `transaction(async (tx) =>
…)` works in both modes. When an invocation transaction stays open longer than
`telemetry.database.longTransactionMs` (default 5000), a diagnostic `RELKIT_DB_LONG_TRANSACTION` names the
function, the database and how long it was held; the transaction is not cut. Under `"per-call"`, publishes and
triggers follow the commit of the write before them, as today: a consumer finds every row written before the
publish.

**Nested calls** (rule 2). If the inner function throws or returns a declared error, only its own writes are
undone, back to its savepoint, and the caller goes on. If the caller fails later, everything is undone. This
is MikroORM's own default. Two nested calls that write to the same database run one after the other, because
they share one connection. An event function, a job step and a request are never nested: each starts its own
transaction. A nested call from a `"per-call"` caller has no transaction to join and follows its own mode.

**Events and job runs after the commit** (rule 10, decided by the user on 2026-12-04). Two paths:

- **Same Postgres entry.** When the event or the job is stored in a Postgres entry that a database of the
  invocation uses, RelKit inserts its row through the invocation's MikroORM transaction, as a raw insert into
  RelKit's own tables. The publish or trigger is itself a write: it opens the transaction when no write has,
  so it is never held in memory, also before the first write and in a handler that writes nothing else.
  Otherwise a durable event would be at most once whenever no write came before it; today `await publish`
  means the row is stored. A consumer or a worker sees it only after the commit, and a rollback removes it.
  Only this producer write path moves; the consumers, workers, leases and schedules of `@relkit/postgres`
  stay on `@effect/sql-pg`.
- **Everything else is held.** A publish or a trigger that goes anywhere else is held in memory and sent when
  the handler ends: after the commit on success, dropped on failure. That covers Inngest, Trigger.dev, Redis,
  another entry and a SQLite database, also before the first write and in a handler that writes nothing.

`trigger` returns the run id at once. RelKit makes it, a UUIDv7, and passes it to the job service as its
idempotency or dedupe key, so the id the handler holds is RelKit's and names the run once it exists. On
rollback no run exists, and the id names nothing.

A held send is at most once. If the process crashes between the commit and the send, the send is lost, and
nothing retries it. A send that fails after the commit is reported with the run id, not undone. Only the
same-entry Postgres path gives an event or a run that commits with the rows. The docs say so plainly.

Rule 10 is in the plan as a later Labs item ("events after commit"). It moves into the Core release because
rule 4 creates the need: today a write commits before the next line publishes, so a consumer always finds the
row. With one transaction per invocation and an immediate publish, a consumer or a job could run before the
commit and miss it.

One behaviour changes for every application: writes of one invocation now commit together. Today each call
outside an explicit `transaction` commits on its own.

### 6. Application config

Connection values are not written in the service. They are named entries of `database`, like caches and
buckets, which keeps secrets out of the graph and lets tests swap an entry.

```ts
// relkit.config.ts
database: {
  default: postgres(),                                                 // DATABASE_URL
  billing: postgres({ replicas: [binding.secret("BILLING_REPLICA_URL")] }),   // BILLING_DATABASE_URL, else DATABASE_URL
  documents: mongo(),                                                  // DOCUMENTS_MONGO_URL, else MONGO_URL
},
```

`replicas` is Labs (decision 13). A Postgres entry can serve the database service, jobs and
events at once; they share the connection values, not the client. So one entry can hold two pools: the
database service's, and the one of jobs and events. `postgres()` and `mysql()` take `pool: { max }` for the
first; the second keeps its own options. An invocation that writes holds one connection until it returns, so
the docs say how to count the connections of an entry against the server's limit.

```ts
database: { default: postgres({ pool: { max: 10 } }) },
```

### 7. Schemas from entities

Every payload of an entity is read from one place, `Entity.schema`, and has a type of the same name:

| Schema | Type | Shape |
| --- | --- | --- |
| `User.schema.row` | `Row<typeof User>` | What a query returns: the entity's own fields, with a `belongsTo` relation as its key |
| `User.schema.insert` | `Insert<typeof User>` | What `insert({ data })` takes: a field with a default or a generated value is optional |
| `User.schema.update` | `Update<typeof User>` | What `update({ data })` takes: every field optional, without the primary key |
| `User.schema.id` | | The primary key alone, for a function that takes one row's key |
| `User.schema.page` | `Page<typeof User>` | What `findMany` returns with `page`: `rows`, `total`, `page`, `perPage`, `lastPage`, `nextPage` |
| `User.schema.page(rowSchema)` | `Page<typeof User, Row>` | The same page, whose `rows` hold `rowSchema`'s shape, such as a narrowed row or a row with a populated relation |

Each is a Standard Schema value, usable as a function's `input` and `output`. RelKit owns five helpers on
them: `pick`, `omit`, `partial`, `extend`, and `with` on `row`. `with("memberships")` adds a populated
relation, the related row for `belongsTo` and a list of rows for `hasMany`, one level deep, to match a query
that uses `populate`. `extend` takes fields of any Standard Schema library, so an application on Valibot or
ArkType needs no Zod. `context.database.zodSchemas` is removed; the plan kept it, but it would need `zod`
installed and a second schema builder for the same shapes.

**A page of another row shape.** `Entity.schema.page` is also callable with any row schema, so a page of a
narrowed row or of a row with a populated relation has a spelling (the user, 2026-12-05):

```ts
output: Order.schema.page(Order.schema.row.pick("id", "status")),
output: User.schema.page(User.schema.row.with("memberships")),
```

Uncalled, `schema.page` is the page of `schema.row`. Called, it takes any Standard Schema value for one row,
usually `schema.row` after `pick`, `omit`, `extend` or `with`, and returns the page schema with that row
inside `rows`; the other five props are the same. The type is `Page<typeof Entity, Row>`, with `Row` the
argument's output type. It converts to JSON Schema when the row schema does, through `getJsonSchema`; a row
schema that cannot is reported unavailable, as today for any schema. The handler is still what returns rows of
that shape, for example through `populate`; `findMany` does not narrow its rows from the output schema.

**JSON Schema.** RelKit reads a function's schemas as JSON Schema in three places: the OpenAPI document that
the Scalar reference shows, request inference, which turns `?page=3` into a number
(`packages/relkit/src/runtime-hono/request-inference.ts`, through `getJsonSchema`), and the tool schema of
`asTool` and the MCP server. Each entity schema, and each result of `pick`, `omit`, `partial`, `extend` and
`with`, therefore converts to JSON Schema through RelKit's existing `getJsonSchema`, built from the entity's
field metadata. A field added with `extend` converts through its own library; when that library cannot,
`getJsonSchema` reports it unavailable, as it does today for any schema.

```ts
input: User.schema.insert.pick("email").extend({ organizationId: z.string().min(1) }),
output: User.schema.row.with("memberships"),
```

A whole function, where the output schema matches a query that populates the relation:

```ts
defineFunction({
  input: User.schema.insert.pick("email").extend({ organizationId: z.string().min(1) }),
  output: User.schema.row.with("memberships"),
  handler: async ({ email, organizationId }, { database }) => {
    const user = await database.users.insert({ data: { email } });
    await database.memberships.insert({
      data: { organizationId, user: user.id, role: "member" },
    });
    // both writes commit together when the handler returns (decision 5)
    return database.users.findOneOrFail({ where: { id: user.id }, populate: ["memberships"] });
  },
});
```

**Dates.** JSON has no date type. `schema.insert` and `schema.update` take an ISO 8601 string for a date or
datetime field and give the handler a `Date`; `schema.row` takes a `Date`, and the response carries an ISO
8601 string. The field's JSON Schema is a string with the `date-time` or `date` format. Task 2.8 verifies
this, and the type the generated client gives such a field.

The user decided on 2026-12-04 to group the schemas under `schema`. The plan's `User.insert` read like the
`insert` operation of a repository, and it had no shape for an update or for a populated relation. `with`, and
these types on two entities that reference each other, are not type-checked yet; task 2.8 verifies them.

### 8. API replacement map

Query call sites keep working: the methods keep their names and arguments. What changes is how tables,
extensions, schemas and the service are declared. `database` below is `context.database`.

**Authoring**

| Current | Replacement | Notes |
| --- | --- | --- |
| `sqliteTable` / `pgTable` / `mysqlTable` from `drizzle-orm` | `defineEntity(name, (t) => ({...}))` | One syntax for every driver |
| `defineDrizzleService({ schema })`, with `client` and `dispose` as options | `defineDatabase({ entities })` | The `schema` map becomes the `entities` map with the same keys; `client` and `dispose` go away |
| `@relkit/drizzle/sqlite`, `/pg`, `/mysql`, `openSqliteDatabase` | The entry `sqlite()`, `postgres()`, `mysql()` in `database` | Three entry points become one config entry |
| `default: true`, `id` | Unchanged | |
| `connection: "analytics"` on the service | Unchanged | From the Docker change |
| `dependencies: { databases: { main, analytics } }` | Unchanged | |
| `defineModel({ table, extend })` and `models: { users }` on the service | `extend` in the third argument of `defineEntity` | A callback that receives the repository |
| `overrides: { users: { findOne } }` on the service | The same `extend`, under the method's own name | `({ args, base }) => base(args)` becomes `(args) => repo.findOne(args)` |
| `context.database.zodSchemas.users.insert` | `User.schema.insert`, `.update`, `.row` and `.id`, with `pick`, `omit`, `partial`, `extend`, `with` | Standard Schema, usable as function `input` and `output`; `zodSchemas` is removed |

**Queries**

| Method | Call site | What improves |
| --- | --- | --- |
| `findOne({ where })` | Unchanged | `where` takes operators and related fields; `populate` loads relations |
| `findMany({ where, orderBy, limit, offset })` | Unchanged; default limit stays 100 | The same, plus ordering by several fields, and pages with `page` and `perPage` |
| `insert({ data })` | Unchanged | Can insert related rows in one call |
| `update({ where, data })` | Unchanged | |
| `upsert({ where, create, update })` | Unchanged | Atomic; today it is select-then-write |
| `delete({ where })` | Unchanged | |
| `transaction(async (tx) => ...)` | Unchanged | Optional in most functions, see decision 5 |

**Extensions move into the entity**

```ts
// before: models/users.model.ts, registered with models: { users: usersModel }
export default defineModel({
  table: users,
  extend: {
    byEmailDomain: ({ table, database }, domain: string) =>
      database.select().from(table).where(like(table.email, `%@${domain}`)),
  },
});

// after: in the entity file
export const User = defineEntity("User", (t) => ({ /* fields */ }), {
  extend: (repo) => ({
    byEmailDomain: (domain: string) =>
      repo.findMany({ where: { email: { $like: `%@${domain}` } } }),
  }),
});

// the call site does not change
await database.users.byEmailDomain("acme.com");
```

**Overrides move into `extend`**

```ts
// before: on the service
overrides: {
  users: {
    findOne: async ({ args, base }) => {
      const user = await base(args);
      return user?.active === false ? null : user;
    },
  },
},

// after: in the entity's `extend`, beside the added methods; `base(args)` becomes `repo.findOne(args)`
defineEntity("User", (t) => ({ /* fields */ }), {
  extend: (repo) => ({
    findOne: async (args) => {
      const user = await repo.findOne(args);
      return user?.active === false ? null : user;
    },
  }),
});
```

A replacement changes one method. This one hides inactive users from `findOne`, but `findMany` and relation
loading still return them. For rules about which rows are visible, a filter on the entity covers every query
(Labs, decision 13):

```ts
defineEntity("User", (t) => ({ /* fields */ }), {
  filters: { active: { where: { active: true }, default: true } },
});
```

Use a replaced method for method behaviour, such as extra checks, and filters for data visibility.

**A full function, before and after**

```ts
// before
handler: async ({ email, organizationId }, context) => {
  const data = context.database.zodSchemas.users.insert.parse({ email });
  return context.database.transaction(async (tx) => {
    const user = await tx.users.insert({ data });
    const membership = await tx.memberships.insert({
      data: { organizationId, userId: user.id, role: "member" },
    });
    return { userId: user.id, membershipId: membership.id };
  });
},
```

This handler needs two edits: `zodSchemas.users.insert` becomes `User.schema.insert`, and where a foreign-key column
became a relation, the key is the relation name, here `user` instead of `userId`. It can also be shortened,
because the input schema comes from the entity and the invocation is already one transaction:

```ts
// after, simplified
input: User.schema.insert.pick("email").extend({ organizationId: z.string().min(1) }),
handler: async ({ email, organizationId }, { database }) => {
  const user = await database.users.insert({ data: { email } });
  const membership = await database.memberships.insert({
    data: { organizationId, user: user.id, role: "member" },
  });
  return { userId: user.id, membershipId: membership.id };
},
```

**Tooling and dependent packages**

| Current | Replacement |
| --- | --- |
| `relkit db migrate [--config drizzle.config.ts]`, which runs drizzle-kit in a worker | `relkit db migrate create / up / down / status [--database name]`; `drizzle.config.ts` is deleted |
| `RELKIT_DB_CONFIG`, `RELKIT_DB_DEPENDENCY`, `RELKIT_DB_HISTORY`, `RELKIT_DB_MIGRATE_FAILED` | Codes kept, messages updated |
| `relkit add` with `orm: "drizzle"` as the only choice | `relkit add database --driver <name>` |
| `@relkit/drizzle/server` (`DrizzleOwner`, `withDrizzleWork`, native leases) | Internal to `relkit`; not exported |
| `@relkit/better-auth` reading the Drizzle runtime | A RelKit-owned Better Auth adapter, with auth entities generated from the Better Auth config |
| `@relkit/postgres` `outbox(tx).publish(event, payload)` on a Drizzle transaction | `outbox(database)`; it only needs `query`, which the database has |
| `@relkit/testing` `activateDrizzleTestServices` | The same entry point on the new service; tables created from entities in a test database of the entry's kind |
| Raw Drizzle `sql` in app code | ``database.query(sql`…`)``, with `sql` and `raw` from `relkit/database` |
| Graph service capability `drizzle`, with a dialect | Capability `database`, with a driver; read by `relkit build`, `relkit check` and the Inspector |

### 9. Migrations

```sh
relkit db migrate create [--name <name>] [--initial] [--database <service>]
relkit db migrate up     [--to <name>]   [--database <service>]
relkit db migrate down   [--to <name>]   [--database <service>]
relkit db migrate status [--check]       [--database <service>]
```

- **From the entity diff.** `create` compares the entities with the last recorded schema and writes one
  migration. Nothing is applied by `create`, `relkit add` or `relkit auth generate`.
- **One folder per database service**: `src/services/<service>/migrations`, with its schema snapshot. Auth and
  business entities of one service share one ordered history.
- **Static list in the build.** `relkit build` lists a service's migrations in its output, so a built server
  knows which are pending without reading the source tree.
- **Readiness.** A server with a pending migration does not report ready, in `relkit dev` and in production.
  It names the database service and the command, `RELKIT_DB_MIGRATION_PENDING`, and applies nothing itself.
  The check is the connection's first use (decision 5, rule 1): the server opens the connection while it
  starts and reads the migration log. A failed connection keeps the server not ready with the driver's bounded
  error, as any other missing dependency does.
- **Migrations the image does not know.** After a rolled-back deploy, the database can hold applied migrations
  that are newer than the build's list. The server then reports ready, because nothing of its own is pending,
  and logs one `warn` record, `RELKIT_DB_MIGRATION_UNKNOWN`, naming the service and the unknown names. It never
  runs `down`; rolling a schema back is the developer's call.
- **RelKit's own tables are not part of the diff.** The tables of the Postgres jobs and events backend
  (`relkit_*` by default, or the entry's `schema` and prefix), the migration log, and an old
  `drizzle.__drizzle_migrations` are never created, changed or dropped by a generated migration.
- **Adopting a database that already has its tables.** `create --initial` records the current schema as the
  first migration and marks it as executed when the tables exist. `status --check` then fails with
  `RELKIT_DB_SCHEMA_DRIFT` when the entities and that schema differ. This is how the samples keep their data
  (decision 17), and how any application with an existing database starts.
- **MongoDB** gets blank migrations only; MikroORM generates nothing for it.
- **Scripts.** Generated applications keep `db:generate` (`relkit db migrate create`) and `db:migrate`
  (`relkit db migrate up`).
- **Outputs and exits** follow today's rules: one secret-safe JSON result, 2 for usage and configuration, 1
  for operational failure, 130 for interruption, no automatic retry. Migration dependencies load only for
  these commands.
- **The build can migrate without the CLI.** `relkit build` writes a migrate entry beside the server,
  `.relkit/build/server/migrate.js`, which applies the listed migrations of every database service (`up`
  only). It needs only the production install, so the runtime image can run it. It has the same codes, JSON
  result and exits as `relkit db migrate up`. The image copies `.relkit/build/` into `/app`, so inside the
  image the entry is `server/migrate.js`, beside `server/index.js`.
- **One migrator at a time.** `relkit db migrate up` and the migrate entry hold a lock in the database while
  they apply migrations on Postgres, MySQL and MongoDB. A second run waits and then finds nothing pending, so
  two replicas of one deploy can both run the migrate entry.
- **In production**, migrations run before the new server takes traffic:
  - **SQLite.** The database is a file on the runtime's volume, which the build stage cannot reach. The image
    starts with the start entry of `relkit build`, `server/start.js` (the Docker change). This change makes
    it apply the pending migrations of every `sqlite()` entry, default or not, and then start the server. The
    `Dockerfile` is the same for every kind of entry, so one written before the application had a database
    stays correct. A SQLite application runs one instance, so nothing else writes during it.
  - **Postgres, MySQL and MongoDB.** The host runs the migrate entry as a pre-deploy step, from the new image,
    before it takes traffic. A host with no pre-deploy step runs the migrate entry and then the server in one
    command; the lock makes that safe with several replicas, and the deployment page shows it. The build
    stage, which has the CLI (the Docker change's R1), works too:

```bash
docker run --rm -e DATABASE_URL=postgres://postgres:dev@my-app-db:5432/app --network my-app my-app node server/migrate.js
docker run --rm -e DATABASE_URL=postgres://postgres:dev@my-app-db:5432/app --network my-app my-app-tools ./node_modules/.bin/relkit db migrate up
```

The code names `RELKIT_DB_MIGRATION_PENDING`, `RELKIT_DB_MIGRATION_UNKNOWN` and `RELKIT_DB_SCHEMA_DRIFT` are
proposed. MikroORM 7.2.13's migrator takes no lock of its own (spike task 0.6), so RelKit takes one around it
(task 4.6): `pg_advisory_lock` on Postgres, `GET_LOCK` on MySQL, and on SQLite the write lock of a
`begin immediate` transaction.

Spike task 0.6 found the options that keep RelKit's tables out of the diff: `schemaGenerator.skipTables` with a
pattern built from the Postgres entry's `tablePrefix` (default `relkit`), and `schemaGenerator.ignoreSchema:
["drizzle"]`; each alone leaves the other's tables in the diff as drops. It also found that MikroORM's default
naming strategy renames camelCase columns to snake case and renames existing unique constraints, so adopting a
Drizzle database with `create --initial` uses the `columns: "preserve"` naming and keeps constraint names.

### 10. Authentication with Better Auth

Auth tables are generated from the Better Auth config, so a developer never looks up which tables or fields a
plugin needs. The config is the only source of truth; the CLI turns it into entities and a migration in one
step.

Better Auth's own CLI builds Drizzle schemas by reading `getAuthTables` from `better-auth/db`. RelKit calls the
same function and writes `defineEntity` files instead. This was run: `getAuthTables` on better-auth 1.7.29,
with `organization()` enabled and two custom user fields, returned seven tables. For every field it gave the
type, whether it is optional, unique or indexed, its foreign key with the delete rule, and its default. That
is everything the generator needs.

**One command per change**

```sh
relkit add auth organization
```

```text
✓ Added organization() to src/services/auth/better-auth.ts
✓ Regenerated src/services/database/entities/auth.entities.ts
    + AuthOrganization   (organization)   6 fields
    + AuthMember         (member)         5 fields
    + AuthInvitation     (invitation)     8 fields
    ~ AuthSession        + activeOrganizationId
✓ Created migration Migration20261204_auth_organization.ts
    create table "organization", "member", "invitation"
    alter table "session" add column "activeOrganizationId"

Next: relkit db migrate up
```

| Command | What it does |
| --- | --- |
| `relkit add auth <plugin>` | Adds the plugin to the config, regenerates entities, creates the migration |
| `relkit auth generate` | Regenerates entities and the migration after a hand edit to the config |
| `relkit remove auth <plugin>` | The reverse; the migration that drops tables is created but never applied automatically |

`relkit remove` is a new command group; today the CLI has none.

**What is generated**

```ts
// src/services/database/entities/auth.entities.ts
// Generated by `relkit auth generate` from better-auth.ts. Do not edit.
// relkit-auth-schema: 9f3c21ab

export const AuthOrganization = defineEntity("AuthOrganization", (t) => ({
  id: t.string().primary(),
  name: t.string(),
  slug: t.string().unique(),
  logo: t.string().optional(),
  metadata: t.string().optional(),
  createdAt: t.datetime(),
  members: () => t.hasMany(AuthMember, "organization"),
}), { table: "organization", columns: "preserve" });

export const AuthMember = defineEntity("AuthMember", (t) => ({
  id: t.string().primary(),
  role: t.string(),
  createdAt: t.datetime(),
  user: () => t.belongsTo(AuthUser, { column: "userId" }),
  organization: () => t.belongsTo(AuthOrganization, { column: "organizationId" }),
}), { table: "member", columns: "preserve" });
```

The file also exports `authEntities`, a map keyed by name, which the database service registers with
`entities: { ...authEntities, profiles: Profile }`. Queries then read `database.authUsers.findOne(...)`. To add
query methods to a generated entity, use the service-level `extend`, because the file itself is regenerated.

The plan puts this file in `src/services/auth/entities`. It is generated into the database service instead:
the database service registers it and application entities relate to it, and an import from one service into
another service's folder breaks the service boundary rule (`RELKIT_DOMAIN_BOUNDARY`). Today's hand-written
`schema/auth.ts` is in the database service for the same reason.

**Fixed mapping rules**

Each Better Auth field attribute maps to exactly one piece of entity code, so the output is the same on every
machine.

| Better Auth field | Generated entity code | Seen in the run |
| --- | --- | --- |
| `type: "string"` | `t.string()` | `organization.name` |
| `type: "number"` | `t.integer()` | |
| `type: "number"` with `bigint: true` | `t.bigint()` | |
| `type: "json"` | `t.json()` | Spike 0.2: `jsonb`, round-trips |
| `type: "string[]"`, `"number[]"` | `t.json()`; the adapter declares `supportsArrays: true`, so the column holds a JSON array | Spike 0.2: no portable array column; with `supportsArrays: false` Better Auth writes a JSON string instead |
| `type: "boolean"` | `t.boolean()` | `user.emailVerified` |
| `type: "date"` | `t.datetime()` | `session.expiresAt` |
| `type: ["user", "admin"]` | `t.enum(["user", "admin"])` | The custom `user.role` field |
| `required: false` | `.optional()` | `organization.logo` |
| `unique: true` | `.unique()` | `organization.slug`, `session.token` |
| `index: true` | `.index()` | `member.organizationId`, `invitation.email` |
| `references: { model, field }` | `() => t.belongsTo(Model, { column })`, plus `hasMany` on the other side | `member.userId` to `user.id` |
| `references.onDelete: "cascade"` | `{ onDelete: "cascade" }` on the relation | `session.userId`, `account.userId` |
| `fieldName`, `modelName` | Pinned column and table names | |
| `defaultValue` | Not written as a database default; Better Auth fills the value when it writes | `member.role` is `"member"`, `invitation.status` is `"pending"` |
| No `id` in the field list | `id: t.string().primary()` added to every entity; `id: t.id()`, and integer reference columns, when the config sets `advanced.database.generateId: "serial"` | All seven tables; spike 0.2: Better Auth returns numeric ids as strings |
| `references.onDelete` with another value | The same value on the relation: `"no action"`, `"restrict"`, `"set null"` or `"set default"` | Spike 0.2: the five values of `DBFieldAttributeConfig` |
| `references` without `onDelete` | `{ onDelete: "cascade" }`, as Better Auth's own migrator writes | Spike 0.2: most plugin references, such as `member.userId` |
| Table `indexes` (`fields`, `unique`, `name`) | The entity's `indexes` and `uniques` with that name | Spike 0.2: in the type; no tested plugin sets it |
| `sortable`, `validator`, `transform`, `onUpdate`, `returned`, `input` | Nothing; Better Auth applies them in JavaScript | |
| A type with no rule | The generator writes nothing and fails with `RELKIT_AUTH_FIELD_UNSUPPORTED`, naming the table, the field and the type | |

Spike task 0.2 checked every row against better-auth 1.7.7's `DBFieldType` and `DBFieldAttributeConfig` and
ran them on Postgres with a sign-up round trip: `json`, `bigint` (exact past 2^53), numeric ids and the enum
work as listed; the array, `onDelete` default, table index and JavaScript-only rows were corrected or added
(evidence `spike/README.md`, 0.2).

Better Auth's database documentation confirms the default rule: a `defaultValue` "only applies in the
JavaScript layer; in the database, the field will be optional".

**Guards when someone skips the CLI**

1. `relkit check` and `relkit dev` compare the config's tables with the hash in the generated file's header,
   and fail with the fix:

   ```text
   RELKIT_AUTH_ENTITIES_STALE
     better-auth.ts enables "organization", but auth.entities.ts was generated without it.
     Missing: AuthOrganization, AuthMember, AuthInvitation; AuthSession.activeOrganizationId
     Run: relkit auth generate
   ```
2. `relkit db migrate status` shows the pending migration, and the server does not report ready while one is
   pending (decision 9).
3. Startup keeps today's `RELKIT_AUTH_SCHEMA_MISMATCH`, which names any table or column the database still
   lacks. Better Auth does not validate custom adapters unless they register a check, so RelKit's adapter must
   register one. Spike task 0.2 did: `registerSchemaCheck(adapter, createSchemaCheck(find, "database"))`, where
   `find` reads the tables through MikroORM's `DatabaseSchema.create` and returns `diffSchema(getExpectedSchema(
   options), tables)`. Better Auth then ran it before the next request and named `session.ipAddress` when that
   column was dropped. The helpers come from `@better-auth/core/db/internal`, so `better-auth` stays pinned
   exactly and an upgrade re-runs that check's test.

**Custom fields**

Customization goes in the Better Auth config, never in the generated file:

```ts
// better-auth.ts
user: { additionalFields: { locale: { type: "string", required: false } } },
```

`relkit auth generate` then adds `locale: t.string().optional()` to `AuthUser` and creates the migration.

**Relations from application entities**

The generated file exports ordinary entities, so application data can relate to them with full types. Today
the auth tables are separate, with only a plain `userId` text column.

```ts
export const Project = defineEntity("Project", (t) => ({
  id: t.id(),
  name: t.string(),
  organization: () => t.belongsTo(AuthOrganization),
}));
```

**The adapter**

RelKit owns the Better Auth adapter, built on Better Auth's `createAdapterFactory` (`createAdapter` is deprecated
in better-auth 1.7.7). It implements the adapter methods
(`create`, `findOne`, `findMany`, `update`, `delete`, `count`) on the invocation's session, and `createSchema`
so that `npx auth generate` also produces entity files. Auth queries then appear in the same trace as the
function, under the existing `auth.*` labels. The community MikroORM adapters for Better Auth are small, and
one states it cannot manage the schema, so none is used.

A request to the `/api/auth` mount is not a function invocation, so it has no invocation session. It gets
its own session, and each of its writes commits on its own unless Better Auth opens a transaction. Inside a
function, `context.auth` uses the invocation's session and follows its transaction.

**Existing applications.** The first `relkit auth generate` produces entities that match the current tables,
with column names preserved (Better Auth's camelCase columns such as `emailVerified`), so `create --initial`
adopts them unchanged. The hand-written `schema/auth.ts` and the raw `create table` statements in the commerce
example are deleted.

**What does not change**

- `better-auth.ts` itself, `defineBetterAuthService({ auth })`, and the `/api/auth` mount.
- `context.auth.getSession()` in functions, and `auth: "required"` on routes.
- A Better Auth instance that brings its own database: RelKit uses it unchanged and generates nothing.

### 11. Observability and analytics

Database telemetry plugs into the pipeline RelKit already has; no new exporter, store or handler API is
needed. Today the Drizzle package emits `relkit.database.*` spans through `observeExecution` and
`frameworkTrace`, and the Inspector labels them "database call". This design keeps those names and adds
statement-level and change-level detail from two MikroORM hooks.

```text
handler -> repository method -> MikroORM -> SQL
              |                    |-- logger.logQuery (per statement: text, took, connection)
              |                    '-- event subscriber (transaction, entity changes)
              v
   relkit.database.* span  ->  canonical record -> redaction -> retention + Inspector -> sampling -> Sentry / OTLP
```

**What is recorded, and how**

| Signal | Source | Recorded with | Shown as |
| --- | --- | --- | --- |
| Repository call (`findOne`, `findMany`, `insert`, `update`, `upsert`, `delete`, and custom methods) | RelKit's repository methods | `observeExecution("runtime", "database.<op>")` plus a `relkit.database.<op>` span, as today | A bar in the trace waterfall under the function |
| SQL statement | MikroORM `loggerFactory`; `logQuery` receives `query`, `took`, `label`, `connection` | An event on the active database span: statement text, duration, primary or replica | Statement list on the span |
| Slow query | MikroORM `slowQueryThreshold` | A `warn` record through the same logger as `context.log` | Logs workspace, linked to its trace |
| Transaction | Transaction events (start, commit, rollback) | `relkit.database.transaction` span with a commit or rollback outcome | A bar wrapping the invocation's writes |
| Rows changed | Change sets after each write: type and entity name. The bulk methods and `database.query` have no change set (decision 4): their record carries the row count the database reports, not counts per entity | Workload counts on the write's record: `creates`, `updates`, `deletes` | Counts per entity on the span |
| Connection open and close | RelKit's own acquire and dispose | `relkit.database.acquire`, `relkit.database.close`, unchanged | Startup and shutdown records |
| Migration run | `relkit db migrate` | The existing `Cli.db.migrate` operation, with one record per migration applied | CLI output and Inspector history |

The operation labels stay a fixed set, as the current code requires. Today's labels are all kept: `acquire`,
`close`, `findOne`, `findMany`, `insert`, `update`, `upsert`, `delete`, `transaction`, and `extension` for
custom methods. Three are new: `count`, `query` for `database.query`, and `migrate`. The bulk
methods and `findOneOrFail` use the label of their single-row method.

**Attributes on every database span**

- `relkit.database.profile`: the entry key, such as `default` or `billing`
- `relkit.database.entity`: `Order` (a bounded set, so safe as an attribute)
- `relkit.database.target`: `primary` or `replica`
- For OTLP export, the same facts mapped to OpenTelemetry's `db.*` names

Row ids, parameter values and result rows are never attributes. That matches the existing rule against
secrets and high-cardinality values.

**Redaction**

- MikroORM passes statement text and parameters separately. RelKit records the text only.
- That holds only while MikroORM's `query-params` logger namespace is off. With it on, MikroORM writes the
  parameter values into the statement text it logs. RelKit's logger never enables it, in any mode, and a test
  fails when it is on.
- Parameters are captured only in `development-redacted` mode, through the existing redaction step and the
  `maxBytes` limit.
- Driver error messages can contain SQL and row values. The current rule stays: the trace gets a bounded
  message, and the handler still receives the original error.
- A test seeds a synthetic secret as a query parameter and asserts it appears in no record, diagnostic or
  exporter payload.

**What a developer adds by hand**

Nothing is required. Two existing tools add detail when wanted:

```ts
// group several calls under one named span
const overdue = await context.trace.span("orders.find-overdue", () =>
  database.orders.findMany({ where: { dueAt: { $lt: new Date() }, status: "open" } }),
);

// label one query so it is easy to find in the statement list
await database.orders.findMany({ where, label: "orders.overdue" });
```

**Configuration**

```ts
// relkit.config.ts, beside the existing telemetry settings
telemetry: {
  database: {
    statements: "text",          // "off" | "text"
    slowQueryMs: 200,
    maxStatementsPerSpan: 50,    // overflow is reported as dropped, as elsewhere
    longTransactionMs: 5000,     // RELKIT_DB_LONG_TRANSACTION past this (decision 5)
  },
},
```

**Analytics this makes possible**

| Question | Answered from |
| --- | --- |
| Which functions spend the most time in the database? | Sum of database span time per function |
| Where are the N+1 queries? | Statement count per invocation; a diagnostic fires when one invocation repeats the same statement shape more than a set number of times |
| Which queries are slow? | Slow-query records, grouped by statement text |
| How much do we write, and to what? | `creates`, `updates`, `deletes` per entity |
| Are replicas used? | Share of statements by `target` |
| How often do transactions roll back, and where? | Transaction outcome per function |
| Which function touches which data? | Graph edges: function to database, entity to database, view to entity |

**Inspector additions**

1. Entities, views and databases become graph nodes, so the map shows data ownership.
2. A request's trace gets a Database tab listing its statements in order.
3. A Database page ranks slow statements and shows pending migrations per database.

**Events**

- **Published events and commits.** Events published inside a handler are delivered after the database commit
  and dropped on rollback. The publish record carries which outcome happened. On Postgres, the existing outbox
  writes them in the same transaction instead (decision 5, rule 10).
- **Entity hooks.** Hook runs are counted per entity and hook name; a hook that throws is recorded against the
  flush span.
- **Audit trail, opt-in.** `audit: true` on an entity records who changed which fields, using `context.auth`
  and the change set's field names. Values are not recorded.

### 12. Vector search

Core, by the user's decision on 2026-12-04; the plan had it as Labs. It ships in the breaking release, in
phase 7, with the drivers. MikroORM has no vector column type of its own (Evidence): on Postgres the type
comes from the `pgvector` package, which `@relkit/postgres` carries, and on MongoDB the field is a plain array.

A vector is a field type with its own index and one search method, with the same RelKit API on Postgres and
MongoDB. The Postgres path was run; the MongoDB path was checked against package typings and MongoDB's
documentation but not run.

```ts
export const Document = defineEntity("Document", (t) => ({
  id: t.id(),
  content: t.text(),
  organizationId: t.string(),
  embedding: t.vector(1536).optional(),
}), {
  indexes: [{ on: "embedding", type: "vector", distance: "cosine", filterBy: ["organizationId"] }],
});

const matches = await database.documents.findNearest({
  field: "embedding",
  to: queryVector,
  where: { organizationId },
  limit: 5,
});
```

**What this produces on Postgres.** MikroORM 7.2.13 with pgvector's `VectorType` generated the following from a
`defineEntity`, and the statements ran on PostgreSQL 19 with pgvector 0.8.7:

```sql
create table "document" ("id" serial primary key, "content" text not null,
  "organization_id" varchar(255) not null, "embedding" vector(1536) null);
create index "document_embedding_idx" on "document" using hnsw ("embedding" vector_cosine_ops);

select "d".* from "document" as "d" where "d"."organization_id" = 'acme'
  order by "embedding" <=> '[1,2,3]' asc limit 5;
```

**How the two databases differ**

| | Postgres | MongoDB |
| --- | --- | --- |
| Storage | `vector(N)` column from the pgvector extension | An array of numbers in the document |
| Type in MikroORM | None built in; pgvector's `VectorType` from `pgvector/mikro-orm` | A plain array |
| Index | HNSW or IVFFlat, a normal table index | A `vectorSearch` search index, created with the driver's `createSearchIndex` |
| Query | `order by embedding <=> $1` | A `$vectorSearch` stage, sent through MikroORM's `aggregate` |
| Largest indexable vector | 2,000 dimensions; 4,000 as `halfvec` | 8,192 dimensions |
| Filtering | Applied after the index scan, so results can come back short | Only on fields declared in the index as `filter` |
| Freshness | Index updates with the write | Eventually consistent |
| Result value | `distance` on each row, lower is closer | `score` on each row, higher is closer |
| Availability | Postgres 13+ with pgvector installed | Atlas, or self-managed 8.2+ with the `mongot` search process |

**What RelKit has to handle on Postgres.** Items 1 to 4 were observed in the test run. Item 5 is from
pgvector's documentation.

1. **Rows without an embedding are returned.** A row whose embedding was null came back after the real matches.
   `findNearest` adds `embedding is not null`.
2. **Filtered searches can come back empty.** With 5,000 rows, 50 matching the filter and a limit of 10, the
   default query returned 0 rows. With `hnsw.iterative_scan = strict_order` it returned 10. `findNearest` sets
   iterative scan whenever `where` is present.
3. **Large embeddings need `halfvec`.** An HNSW index on `vector(3072)` failed with "column cannot have more
   than 2000 dimensions for hnsw index". The same index on `halfvec(3072)` was created. `relkit check` fails
   when an indexed `t.vector(n)` has more than 2,000 dimensions and is not declared as half precision.
4. **The extension is not created for you.** MikroORM's schema output had no `create extension` statement. The
   migration generator adds `create extension if not exists vector` first.
5. **Index builds should not block writes.** pgvector's documentation says to create indexes concurrently in
   production. That needs a non-transactional migration, which the generator emits for vector indexes.
6. **Iterative scan needs pgvector 0.8.0.** An older pgvector rejects the setting. `findNearest` reads the
   installed version on first use and fails with `RELKIT_DB_VECTOR_VERSION`, naming both versions. It sets the
   scan with `set local`, inside a transaction, so the setting does not stay on a pooled connection.

**What RelKit has to handle on MongoDB.** These come from the installed packages' typings and MongoDB's
documentation.

1. **Filter fields must be declared.** MongoDB requires each filtered field to be indexed with the `filter`
   type. `filterBy` declares them, and `relkit check` fails when `findNearest` filters on an undeclared field.
2. **New rows are not searchable at once.** MongoDB states that the latest data might not be available
   immediately and that its vector indexes are eventually consistent. This is documented for users, and tests
   poll `listSearchIndexes` until the index reports `queryable`, as MongoDB's own example does.
3. **MikroORM has no search-index helper.** Its MongoDB driver exposes `aggregate` and `getCollection`, but
   nothing for search indexes, and it generates only blank migrations for MongoDB. RelKit writes the
   `createSearchIndex` call, with `type: "vectorSearch"`, into the migration.
4. **A separate process is required when self-managed.** Vector search runs in `mongot`. In development the
   `compose.yaml` service uses MongoDB's `atlas-local` image, which MongoDB says is for evaluation only
   (decision 15).

**Embeddings and agents**

- RelKit does not call an embedding model inside a write. A task computes the embedding after the row is saved
  and writes it with `update`.
- A function that calls `findNearest` becomes an agent tool through the existing `asTool`.
- `findNearest` gets its own span label. The vector is never recorded; dimensions, limit and distance metric
  are.

**Not yet tested**: MikroORM connected to a live Postgres for these queries (the SQL it generated was run
directly); anything on a live MongoDB. Because vector search is Core, tasks 7.5 and 7.6 run both against live
databases before the release. Each row carries the database's own result field ("Decided", 2026-12-06).

### 13. Labs capabilities

Each ships as Labs after the breaking release, in any order, and moves to Core only with tests on every Tier 1
runtime and a docs guide.

| Capability | API | Notes |
| --- | --- | --- |
| Filters | `filters: { active: { where, default: true } }` on an entity | Covers every query and relation load. Tenant filters are the first use |
| Read replicas | `postgres({ replicas: [...] })`, `database: "read"` on a function | A `"read"` function uses replicas and rejects write methods, in types and at run time. Open question 2 |
| Views | `defineView(name, ...)`: a virtual entity backed by a query, or a database view with `view: true` / `{ materialized: true }` | Read-only repositories; registered in `entities` |
| Entity hooks | Lifecycle hooks on an entity | Counted per entity and hook name in telemetry |
| Audit trail | `audit: true` on an entity | Records who changed which fields; never values |

**Order.** Build tenant filters first. Filters are where a framework adds something an ORM alone cannot, and
they depend only on the session lifecycle of phase 2. The plan's second early item, events after commit, is
already in the Core release (decision 5).

### 14. Tests

```ts
// unchanged: the templates' tests
const testApp = await createTestApplication(config, { resourceProviders: "fake" });
```

`@relkit/testing` keeps its entry point. With fake resource providers, each database service gets a test
database of the same kind as its entry, with every table created from its entities and scoped to the test, so
a developer tests the full schema and not a part of it:

| Entry | Test database | Needs |
| --- | --- | --- |
| `sqlite()` | In-memory SQLite, the runtime's built-in driver | Nothing |
| `postgres()` | An embedded Postgres (PGlite) inside the test process, with pgvector | Nothing; `@relkit/testing` carries it |
| `mysql()`, `mongo()` | A fresh database on the service of `compose.yaml`, dropped after the run | `docker compose up -d`; no embedded engine exists for either |

The embedded Postgres runs the same dialect as production, so vectors, Postgres enums and `jsonb` work in
tests. It is carried by `@relkit/testing`; the developer installs nothing. The plan used in-memory SQLite for
every application; the user chose the embedded Postgres on 2026-12-04. Spike task 0.8 ran the ported example's
tests on it through `@mikro-orm/pglite` 7.2.13 on Node 22, Node 24 and Bun, with a `vector(3)` column and an
HNSW index: all pass. `@relkit/testing` carries `@mikro-orm/pglite`, `@electric-sql/pglite` at the version
`@mikro-orm/pglite` pins (0.6.0) and `@electric-sql/pglite-pgvector` (0.1.1), which PGlite 0.6 ships separately
and hands to the driver as `driverOptions: { pglite }`. A fresh cluster with the vector extension and the
schema takes about 0.9 to 1.0 s to start, so the harness starts one per test file and resets its tables
between tests.

For MySQL and MongoDB the harness reads the entry's variable (`MYSQL_URL`, `MONGO_URL`), creates a database
with a unique name for the test run, builds every table or collection from the entities, and drops it at the
end. Nothing in the developer's own database is touched. When the service does not answer, the harness fails
with a coded error that names the variable and the two commands, `relkit docker` and `docker compose up -d`.
The code `RELKIT_TEST_DATABASE_UNAVAILABLE` is proposed. This is the one place where tests need a running
service; the Docker change's rule that tests need none still holds for SQLite and Postgres applications.

Verification for this change: the `examples/data-model` tests on Bun, Node 22 and Node 24; type tests on
TypeScript 5.9 and 7 for relations, `extend` with an added and a replaced method, and `connection`; the synthetic-secret test; the
existing Inspector database-call tests, unchanged; `examples/data-model/tests/migrations.test.ts` on the new
commands; a Better Auth run of sign-up, sign-in and session with the organization plugin.

### 15. Development services and the image

Builds on `relkit docker` of the Docker change. Nothing here starts a container.

- `compose.yaml` gets a MySQL service for a `mysql()` entry, with `MYSQL_URL` in `.env.local`; a `mongo`
  service for a `mongo()` entry; and the `atlas-local` image when that entry has a vector index. Its Postgres
  service is already the pgvector image (the Docker change), so a vector field changes nothing in it. `mysql()` reads `MYSQL_URL`, and a named entry
  `<KEY>_MYSQL_URL`, else `MYSQL_URL`; it never falls back to `DATABASE_URL`, which holds a Postgres address.
- The RelKit package of an entry (`@relkit/postgres`, `@relkit/mysql`, `@relkit/mongodb`) is an application
  dependency, written by `relkit add database`, and brings its driver with it, so the image's production
  install has both. `relkit build` fails with `RELKIT_DB_DEPENDENCY` and names the RelKit package when it is
  missing.
- `relkit build` writes the migrate entry `.relkit/build/server/migrate.js` (decision 9). The start entry
  `server/start.js` applies the migrations of every `sqlite()` entry before it starts the server; the
  `Dockerfile` of `relkit docker` is not changed by this change.
- The image test of the Docker change gains two cases. A Postgres app with an entity: the first start is
  refused with `RELKIT_DB_MIGRATION_PENDING`, the migrate entry run from the runtime image makes it ready, and
  `relkit db migrate up` from the build stage does the same on a fresh database. A SQLite app with an entity:
  the container applies its migration on start, on a mounted volume, and becomes ready.
- The deployment page says: run the migrate entry as a pre-deploy step before the new image takes traffic; a
  SQLite app does it on start.

### 16. No deprecation window

Decided by the user on 2026-12-04. Drizzle is removed in the release that adds `relkit/database`. Nothing warns
first; there is no `RELKIT_DEPRECATED_DRIZZLE`, no `relkit migrate` rule and no migration guide. A removed
spelling is a type error, and `relkit check` names the replacement:

```text
service.ts:3   "@relkit/drizzle" was removed. Use defineDatabase from "relkit/database".
$ relkit db migrate --config drizzle.config.ts
Unknown option: --config. Run `relkit db migrate up`.
```

The plan's eight migration steps are kept as follows:

| Plan step | Here |
| --- | --- |
| 1. Tables to entities | By hand; the changelog shows one table before and after |
| 2. Column names pinned | `columns: "preserve"`, or a pinned name per field; documented |
| 3. Service rewritten | By hand; changelog row |
| 4. Query calls left alone | True by design; only a foreign key that became a relation changes its key |
| 5. Overrides moved | By hand, into `extend`; `base(args)` becomes `repo.<method>(args)`; changelog row |
| 6. Extensions listed for hand work | By hand; changelog row with the before and after of decision 8 |
| 7. Schema adopted, not recreated | `relkit db migrate create --initial` (decision 9) |
| 8. Check that a second migration is empty | `relkit db migrate status --check` (decision 9) |

Old Drizzle migration files stay in the repository as history and are no longer run. The changelog entry of
the release carries the tables of decision 8.

### 17. Repository samples

`examples/data-model`, `examples/commerce` and `examples/auth-drizzle` are rewritten by hand in this change,
each in the task whose gate needs it (decision 20), keeping their data and applied migration history: `create --initial` adopts each existing database and
`status --check` proves the entities match it. `auth-drizzle` is renamed `examples/auth`. Afterwards each
sample passes `relkit check`, the type check and a fresh `relkit dev --prepare`.

### 18. What goes and what stays

| Item | Fate | Reason |
| --- | --- | --- |
| `relkit/database`, `relkit/database/advanced` | add | The one database module |
| `@relkit/drizzle` and `/sqlite`, `/pg`, `/mysql`, `/server` | delete | Replaced |
| `defineDrizzleService`, `defineModel`, `openSqliteDatabase`, `openPostgresDatabase`, `openMysqlDatabase` | delete | `defineDatabase`, `defineEntity`, the `database` entries |
| `drizzle.config.ts`, drizzle-kit, the migration worker of `db.ts` | delete | `relkit db migrate` on MikroORM's migrator |
| The Drizzle patch, its pins and its registration in scaffolding | delete | `@relkit/drizzle` is its last user, once the Docker change has removed `@relkit/effect-mq` (decision 23) |
| The Drizzle runtime of `@relkit/better-auth`, the Drizzle test services of `@relkit/testing`, the `./drizzle` export of `@relkit/postgres` | keep beside the new code until task 7.1, then delete | Every phase passes while the samples move (decision 20) |
| `@relkit/postgres` `./drizzle` export | delete | `outbox(database)` moves to the package root |
| `mysql()`, `@relkit/mysql` | add | New in this change, on MikroORM; the Docker change does not add them |
| Producer writes of events and job runs in `@relkit/postgres` | change: through the invocation's transaction on the same entry | Decision 5, rule 10; consumers and workers stay on `@effect/sql-pg` |
| `RELKIT_DB_*` codes, `RELKIT_AUTH_SCHEMA_MISMATCH` | keep | Messages updated |
| Method names, default limit 100, `context.database`, `context.databases`, `dependencies.databases` | keep | Call sites do not change |
| `context.database.zodSchemas` | delete | `Entity.schema.insert` and its siblings with RelKit's helpers |
| Optional peers `drizzle-orm`, `pg`, `mysql2` of the application | delete | RelKit's packages carry the drivers |
| `relkit.database.*` span names, the fixed label set, redaction | keep | Telemetry parity |
| `defineBetterAuthService({ auth })`, `/api/auth`, `context.auth` | keep | Only the adapter changes |
| `@relkit/testing` entry point | keep | In-memory SQLite from entities |
| `outbox(tx)` on a Drizzle transaction | change to `outbox(database)` | It needs only `query` |
| `orm` option of `relkit add` | delete | `--driver` |
| Capability kind `drizzle` in the graph, build and check | rename to `database` | One kind |
| `examples/auth-drizzle` | rename to `examples/auth` | No Drizzle in it |
| Templates' agent skill `SKILL.md` and references `data-apis.md`, `cli.md`, `testing-apis.md`, `domain-apis.md`, `deployment.md`, `observability-apis.md`, `config-environments.md`; the canonical `.agents/skills/relkit-app/SKILL.md` | rewrite | They teach the Drizzle API, per-call commits, and database telemetry and configuration that change here |
| The 156 files in `apps/docs` that mention Drizzle | rewrite | New API |
| Old Drizzle migration files in samples | keep, not run | History |
| Historical records that mention Drizzle: `CHANGELOG.md`, `RELEASE_NOTES.md`, `docs/records`, `docs/reviews`, `docs/evidence`, `docs/briefs`, `docs/superpowers`, `tests/jobs/compatibility/evidence`, `tests/agent-evals/results`, archived specs | keep | They record what was true then; the removal search exempts them |

Other dependents, each changed in phase 5 or 7:

| Area | Files |
| --- | --- |
| Repository tests | `tests/core-app` (its `drizzle.config.ts`, services and Better Auth test), `tests/integration/database`, `tests/generator`, `tests/types`, `tests/unit` rows that name Drizzle, `tests/editor/fixture` |
| Repository skills | `.agents/skills/use-effect/references/drizzle-effect.md` and the use-effect files that link it |
| Scripts | `consumer-dependency-policy.ts`, `boundary-imports.ts`, `first-party-exports.ts`, `authoring-scan.ts`, `release-package-contract-tables.ts`, `release-package-descriptions.ts`, `release-package-leaves.ts`, `release-plan.ts`, `packed-postgres-consumer.ts`, `pack-export-install.ts`, the `consumer-packed-type*` files, `scripts/tests/server-runtime/production-auth-*.ts`, `runtime-features.sh`, `scope-policy.ts`, `metrics/packages.ts`, `portability-baseline.json` |
| Inspector | `apps/inspector/lib/graph-semantics.ts`, `graph-node-meta-capability.ts`, `graph-hierarchy.ts`, `fixtures/logistics.graph.json` |
| Diagnostic texts | `packages/relkit/src/diagnostics/codes/cli.ts`, `auth.ts`, `compiler.ts`, `deploy-targets.ts` |
| Workspace | `tsconfig.json` (the `packages/drizzle` reference), root `package.json` (the `drizzle-orm` and `drizzle-kit` catalog rows and the patch), `bun.lock`, `docs/dependencies.md`, `README.md`, `examples/README.md` |
| Node floor | `apps/docs/content/docs/modules/deployment/runtimes.mdx` (Node 22.13), the creator's runtime check, `packages/cli/tests/runtime/semver.test.ts`, `tests/unit/package-engines.test.ts` |

### 19. Core and Labs

The maturity policy allows no new feature area before 1.0 without an approved change. This change is that
approval for the Labs rows. The user approved this table on 2026-12-05, on condition of a go spike, which
task 0.9 recorded the same day ("Decided").

| Capability | Tier |
| --- | --- |
| Entities, relations, `defineDatabase`, repositories and their methods, pagination, `extend` | Core |
| One session and transaction per invocation, a savepoint per write, `transaction: "per-call"`; publishes and triggers follow the commit | Core |
| Schemas from entities | Core |
| `database.query`, `sql`, `raw` | Core |
| SQLite, Postgres, MySQL and MongoDB drivers | Core |
| Vector search on Postgres and MongoDB: `t.vector`, the vector index, `findNearest` | Core |
| `relkit db migrate` commands | Core |
| Auth entities, the auth commands, the Better Auth adapter | Core |
| Database telemetry and the Inspector additions | Core |
| `relkit/database/advanced`, with `entityManager(database)` | Labs |
| Replicas and `database: "read"`, views, filters, hooks, audit | Labs |

MongoDB, and vector search on it, are Core only if spike task 0.7 passes. If it fails, both ship as Labs:
task 0.9 then changes this table, the `document-databases` and `vector-search` deltas, the proposal and
tasks 7.3, 7.6 and 7.7 before the approval of task 1.1.

### 20. Phases and gates

Nothing new is added until parity with today's behaviour is proven. Phases 2 to 8 are one breaking release,
the one after `0.13.0`, and it must ship before 1.0.

| Phase | Plan phase | Work | Gate to pass |
| --- | --- | --- | --- |
| 0. Spike | 0 | Port `examples/data-model` by hand, with no framework changes kept | Better Auth works, reload p95 stays under 1 s, `relkit check` adds at most 260 MiB, Bun passes, both SQLite dialects pass with savepoints, one copy of MikroORM core loads, a live MongoDB run and an embedded Postgres run are recorded |
| 1. Approval | 1 | This change, a decision record, and the deferred deltas once the Docker change is archived | Change approved; the Core and Labs split of decision 19 accepted |
| 2. Core module | 2 | `relkit/database`: entity syntax, `defineDatabase`, repositories with the current method names, `extend` for added and replaced methods, one transaction per invocation, publishes after commit; SQLite and Postgres drivers | The data-model tests pass on Bun, Node 22 and Node 24 |
| 3. Telemetry parity | 3 | Session spans, statement events, redaction, the fixed label set | Existing Inspector database-call tests pass unchanged; the synthetic-secret test passes |
| 4. Migrations | 4 | `relkit db migrate` commands, one folder per database service, static migration list in `relkit build`, readiness check for pending migrations | `examples/data-model/tests/migrations.test.ts` passes on the new commands |
| 5. Dependents | 5 | Better Auth adapter, entity generation and the auth CLI commands, `@relkit/testing`, the Postgres outbox, `relkit add`, the Inspector, templates and their agent skill references, docs | `bun run prepush:full` is green |
| 6. Samples and changelog | 6 | Each sample's database adopted (the samples themselves move in tasks 2.3 and 5.1); the changelog tables | Samples keep their data and history; every removed name has a changelog row |
| 7. Removal, MySQL and MongoDB | 8 and part of 7 | Delete `@relkit/drizzle`; add the MySQL and MongoDB drivers, vector search on Postgres and MongoDB, and their CI jobs (decision 22) | No package, template, skill or doc mentions Drizzle outside the historical records of decision 18; the database tests pass on MySQL and MongoDB on every Tier 1 runtime in CI and in the nightly run; vector search passes against a live Postgres with pgvector and a live MongoDB with `mongot`, and has its guide |
| 8. Release | | Release check, local CI | `bun scripts/ci-local.ts` passes on the commit |
| 9. New capabilities | 7 | Filters, replicas with `database: "read"`, views, hooks, audit; each ships as Labs first | Each has tests on every Tier 1 runtime and a docs guide before moving to Core |

**Go / no-go** after phase 0: proceed if Better Auth passes and the reload budget holds. If Better Auth fails,
this change stops: Drizzle stays and is exposed directly instead of through the model layer.

Every other spike task has a pass bar and a stated way on when it fails, written into task 0.9:

| Spike task | Pass bar | If it fails |
| --- | --- | --- |
| 0.4 SQLite dialects | Rows, no rows, commit, rollback and savepoint pass on Bun and Node | The user decides on `better-sqlite3` |
| 0.5 Two SQLite writers | The second writer waits and then succeeds | Functions on a `sqlite()` entry default to `"per-call"` |
| 0.5 100 writes beside readers | The bar the user sets for the readers' time | The user decides on the savepoint per write |
| 0.6 RelKit's tables out of the diff | One option keeps them out | Ask the user |
| 0.7 Live MongoDB | The repository methods, a commit and a rollback pass on Bun and Node | MongoDB and its vector search ship as Labs (decision 19) |
| 0.8 Embedded Postgres | The ported tests pass on PGlite on Bun and Node | Tests of a Postgres application use in-memory SQLite (decision 14) |
| 0.5 Query speed of `update` and `delete` | The bar the user sets against Drizzle | Ask the user |
| 0.3 Check memory | At most +260 MiB | Ask the user |

**Spike result (task 0.9, 2026-12-05): go.** Better Auth passed and the reload budget held, and every other
spike task met its pass bar, so no way-on column applies: MongoDB and its vector search stay Core, functions on
a `sqlite()` entry keep the invocation transaction, and tests of a Postgres application run on PGlite. Each run
is in `evidence/spike/README.md` with its raw output in `evidence/spike/results/`. Host: macOS arm64, local
Docker containers, MikroORM 7.2.13, one measured run of 0.3 and 0.5.

| Spike task | Pass bar | Measured | Result |
| --- | --- | --- | --- |
| 0.1 Port of `examples/data-model` | Its tests pass on Node 22 | Six test groups pass on SQLite, Postgres and MySQL; `upsert` with `update` ≠ `create` works on all three | Pass; MySQL upsert rule added to decision 4 |
| 0.2 Better Auth | Sign-up, sign-in, session; the schema check names a missing column | Pass with `organization()` on SQLite and Postgres, Bun and Node 22; the check names `session.ipAddress` | Pass; decision 10's mapping corrected |
| 0.3 Reload p95, 100 functions + 30 entities | Under 1 s | 842 ms (736 ms without entities) | Pass |
| 0.3 `relkit check` memory over the project's `tsc` | At most +260 MiB | +207.7 MiB | Pass |
| 0.4 SQLite dialects | Rows, no rows, commit, rollback, savepoint on Bun and Node | All pass on Bun 1.3.10, Node 22.23.2 and 24.22.2, SQLite and Postgres; one MikroORM core on Bun, npm and pnpm installs; no native addon | Pass |
| 0.5 Two SQLite writers | The second waits and then succeeds | In one process it waits; in a second process it waits with `busy_timeout` | Pass; decision 1 adds `busy_timeout` and one connection per entry |
| 0.5 100 writes beside readers | Readers' p95 with savepoints at most 1.2× without (user, 2026-12-05) | 0.995× | Pass |
| 0.5 `update` and `delete` speed | Median at most 2× today's Drizzle service, SQLite and Postgres (user, 2026-12-05) | SQLite 1.02× and 0.71×; Postgres 1.81× and 0.97× | Pass; Postgres `update` is close, see task 2.3 |
| 0.6 RelKit's tables out of the diff | One option keeps them out | `skipTables` for `relkit_*` with `ignoreSchema: ["drizzle"]` | Pass |
| 0.7 Live MongoDB | Repository methods, commit and rollback on Bun and Node | Pass on a replica set; a standalone server refuses transactions | Pass; MongoDB stays Core |
| 0.8 Embedded Postgres | Ported tests on PGlite on Bun and Node | Pass on Bun, Node 22 and 24 with a vector column; start 0.86 to 1.02 s | Pass |

The `update` of the spike's repository is two statements (`nativeUpdate`, then a select) against Drizzle's one
`update … returning`, because MikroORM 7.2.13's query builder has no `returning()`. Task 2.3 makes it one
statement on Postgres and SQLite through the platform's `returning`, or keeps two only if the Postgres ratio
stays under the bar in its own test.

**MikroORM packages each RelKit package carries**, all at one exact version (7.2.13 at the spike). Every package
that carries one also lists `@mikro-orm/core` at the same exact version as a dependency; with Bun, npm and pnpm
that installed one copy of the core (spike task 0.4).

| RelKit package | Carries |
| --- | --- |
| `relkit` | `@mikro-orm/core`, `@mikro-orm/sql` (its `SqliteDriver` and `NodeSqliteDialect`), `@mikro-orm/migrations` (the migrate entry runs from the production install), `kysely` at the version `@mikro-orm/sql` pins (0.29.9). The `bun:sqlite` dialect is RelKit's own code in `relkit/runtime/bun` |
| `@relkit/postgres` | `@mikro-orm/core`, `@mikro-orm/postgresql` (with `pg`) |
| `@relkit/mysql` | `@mikro-orm/core`, `@mikro-orm/mysql` (with `mysql2`) |
| `@relkit/mongodb` | `@mikro-orm/core`, `@mikro-orm/mongodb` (with `mongodb` 7.9.1), `@mikro-orm/migrations-mongodb` |
| `@relkit/testing` | `@mikro-orm/core`, `@mikro-orm/pglite`, `@electric-sql/pglite` at the version `@mikro-orm/pglite` pins (0.6.0), `@electric-sql/pglite-pgvector` (0.1.1) |
| `@relkit/better-auth` | No MikroORM package: it reaches the session through `relkit/database/advanced`; `better-auth` stays pinned exactly because the schema check uses `@better-auth/core/db/internal` |
| `@relkit/cli`, `@relkit/inspector` | No MikroORM package; the CLI runs migrations through `relkit` |

Never carried: `@mikro-orm/sqlite`, `@mikro-orm/better-sqlite`, `better-sqlite3`, or any other native addon.

**Both services side by side until task 7.1.** `@relkit/drizzle`, and its support in `@relkit/better-auth`,
`@relkit/testing` and `@relkit/postgres`, stay in the repository beside the new code until task 7.1 deletes
them. No release ships both. A sample moves in the task whose gate needs it: `examples/data-model` in task
2.3, and `examples/commerce`, `examples/auth-drizzle` and the Better Auth test of `tests/core-app` in task
5.1. Phase 6 then adopts each sample's database and proves its data and history are unchanged.

### 21. MongoDB

Decided by the user on 2026-12-04: since RelKit adopts MikroORM, it covers the databases MikroORM covers that
RelKit names, SQLite, Postgres, MySQL and MongoDB. MongoDB was left out before only because Drizzle does not
support it. It is Core and ships in the same release, in phase 7.

```ts
database: { default: postgres(), documents: mongo() },   // DOCUMENTS_MONGO_URL, else MONGO_URL
```

```ts
export default defineDatabase({ entities: { articles: Article }, connection: "documents" });
```

| Topic | On MongoDB |
| --- | --- |
| Package | `@relkit/mongodb`, which carries the driver; `relkit add database --driver mongo` |
| Entities and methods | The same `defineEntity` and the same repository methods |
| Relations | References between collections of one database; no join across two databases |
| Migrations | Blank files only; MikroORM generates nothing for MongoDB, and there is no schema to adopt |
| Transactions | Need a replica set. On a standalone server there is no transaction, so RelKit refuses to start with a coded error instead of dropping rule 4 and rule 5 silently |
| Savepoints | None. A failed write aborts the transaction: the invocation fails with `RELKIT_DB_TRANSACTION_ABORTED`, even when the handler catches the error. A nested call joins the caller's transaction with no savepoint, so its failure fails the caller. `transaction: "per-call"` lets a function go on after a failed write. Spike task 0.7: a caught duplicate aborted the transaction as stated, and MikroORM's own nested `transactional` fails on MongoDB ("Transaction already in progress"), so RelKit joins a nested call by running it on the caller's session |
| Development | `compose.yaml` runs MongoDB as a single-node replica set |
| Jobs and events | Still need a Postgres entry; MongoDB serves the database service only |
| Better Auth | Runs on the default database service; verified on MongoDB in phase 7, or the check says that auth needs a SQL database |
| Vector search | Core, with its own index and query (decision 12) |
| Tests | A fresh database on the `compose.yaml` service (decision 14) |

Spike task 0.7 ran the repository methods, a commit and a rollback on a single-node replica set on Bun and
Node; on a standalone server plain writes work and every transaction fails ("does not support retryable
writes"). The refusal on a standalone server is proposed, with the code `RELKIT_DB_TRANSACTIONS_REQUIRED`, and so is
`RELKIT_DB_TRANSACTION_ABORTED`. MongoDB also ends a transaction after its time limit, 60 seconds by default;
`RELKIT_DB_LONG_TRANSACTION` fires well before that, and the guide names the limit.

### 22. CI and maturity coverage

MySQL, MongoDB and vector search stay Core, as the user decided. The maturity page then requires a test of each
on Bun, Node 22 and Node 24, run every night. CI has none of their services today, so this change adds them:

| Service | Image | Where it runs |
| --- | --- | --- |
| Postgres with pgvector | `pgvector/pgvector` on Postgres 16, pinned by digest, in place of `postgres:16-alpine` | The jobs that run database-module or vector tests: the Postgres job of `checks.yml` and the Postgres leg of `core-runtimes.yml` |
| MySQL | `mysql:8.4`, pinned by digest | A new `mysql` job in `checks.yml` and a new suite in `core-runtimes.yml` |
| MongoDB | `mongo`, as a single-node replica set | A new `mongodb` job and suite. It is started with `docker run … --replSet` in a step, because a service container cannot take a command |
| MongoDB with `mongot` | `mongodb/mongodb-atlas-local`, pinned by digest; it runs a single-node replica set | The MongoDB vector suite |

- `scripts/runtime-features.sh` gains the suites `mysql-conformance`, `mongodb-conformance` and
  `vector-conformance`. `core-runtimes.yml` runs them on the Bun, Node 22 and Node 24 legs, and the nightly
  workflow (`core-nightly.yml`) runs `core-runtimes.yml` with them every night.
- `scripts/ci-scope-table.ts` gains rows for `integrations/packages/mysql/` and
  `integrations/packages/mongodb/`, with new CI groups `mysql` and `mongodb`.
- `scripts/maturity-features.ts` replaces the `Drizzle` row with the database module, MySQL, MongoDB and vector
  search. `scripts/maturity-coverage-table.ts` names the test of each on every Tier 1 runtime.
- `bun scripts/ci-local.ts` runs the new jobs through act, as it runs the Postgres job today.

**Effect on 1.0.** The 1.0 criterion "Core is complete" grows: every Core database and vector search must be
implemented, documented and tested on every Tier 1 runtime before 1.0. That adds three engines and `mongot` to
the nightly run and its run time, and the MongoDB and vector work to the path to 1.0. The target on the
versioning page is the quarter after `0.9.0` ships; RelKit is at `0.12.2`, and this change and the Docker change
both land before 1.0. If a criterion is not met by the target, the versioning page states the new date, which
the user sets (task 8.3).

### 23. @relkit/effect-mq is removed by the Docker change

Decided by the user on 2026-12-04. `@relkit/effect-mq` is Labs. Its only Postgres store is `DrizzleJobStore` from
`effect-mq/drizzle-postgres`, and the upstream `effect-mq` library ships only that store and a Redis store.
Keeping it would keep `drizzle-orm`, drizzle-kit pins and the Drizzle patch in the repository after Drizzle is
removed. RelKit's own Postgres jobs in `@relkit/postgres` cover the same need: durable jobs on a Postgres
entry, with leases, retries and schedules.

The user decided on 2026-12-04, after the second review, to do the removal in the Docker change (its task
6.13), which comes first: that change would otherwise move `effectMq()` to `providers` only for this one to
delete it. This change therefore starts without the package, and has no effect-mq task or delta. What is
left here is the Drizzle patch, its pins and its registration, which go with `@relkit/drizzle` in task 7.1.

## Evidence

Fifteen claims of the plan were checked by running code or by reading the installed packages. All runs used
Node 22 on 2026-12-04.

**Checked by running**

| Claim | How it was checked | Result |
| --- | --- | --- |
| Two entities can reference each other with `() =>` relations | Type-check on TypeScript 7.0.2, with MikroORM 7.2.13's own `defineEntity` and a mock of the RelKit syntax | Passes, including a self-reference and a three-entity cycle |
| Relations without the outer arrow fail | Same type-check | Fails: "implicitly has type 'any'" |
| `extend` as a callback gives a typed repository | Type-check on a mock, with wrong-argument and wrong-field cases | Passes; the object form leaves `repo` untyped |
| pgvector's types work with MikroORM 7 and `defineEntity` | Ran MikroORM 7.2.13 with pgvector 0.3.1, no database | Column type `vector(1536)`; schema and query SQL generated |
| That SQL is valid | Ran it on PostgreSQL 19.0 (PGlite 0.6.1) with pgvector 0.8.7 | Table and HNSW index created; rows returned nearest first |
| Rows with a null embedding are returned | Same run | Returned last, after real matches |
| An HNSW index rejects more than 2,000 dimensions | Same run, `vector(3072)` | "column cannot have more than 2000 dimensions for hnsw index"; `halfvec(3072)` works |
| A filtered vector search can return too few rows | Same run: 5,000 rows, 50 matching, limit 10, index scan forced | 0 rows by default; 10 with `hnsw.iterative_scan = strict_order` |
| Better Auth exposes every table and field attribute | Ran `getAuthTables` on better-auth 1.7.29 with `organization()` | Seven tables with type, optional, unique, index, foreign key and default per field |
| The organization plugin adds one session field by default | Same run | `activeOrganizationId` only; no team field unless teams are enabled |

**Checked in installed packages**

| Claim | Where | Result |
| --- | --- | --- |
| MikroORM has no built-in vector column type | `@mikro-orm/core` 7.2.13 typings, `ColumnType` | Lists `tsvector` but no `vector` |
| MikroORM's MongoDB driver can run aggregation pipelines | `@mikro-orm/mongodb` 7.2.13 typings | `aggregate` on the entity manager and repository; `getCollection` returns the driver collection |
| MikroORM has no search-index helper for MongoDB | Search of the same package | No match for search indexes |
| The MongoDB driver can create vector search indexes | `mongodb` 7.9.1 typings | `createSearchIndex` and `listSearchIndexes`; index type `search` or `vectorSearch` |
| MikroORM supports real database views | `@mikro-orm/core` 7.2.13 typings | `view: true`, or `view: { materialized: true }` for Postgres |

**Checked in this repository, for this design**

| Claim | Where | Result |
| --- | --- | --- |
| The Drizzle package is about 3,000 lines | `packages/drizzle/src` | 3,004 lines |
| Better Auth reads the Drizzle runtime | `packages/better-auth/src` | Eight files import `@relkit/drizzle/server` |
| The label set is fixed | `packages/drizzle/src/operation-tracing.ts` | Ten labels, as listed in decision 11 |
| RelKit's own tables share the application's schema | `integrations/packages/postgres/src/schema.ts` | `"public"."relkit_*"` by default |
| SQLite needs no driver package today | `cli-scaffolding` spec, `packages/drizzle/src/sqlite-client` | `bun:sqlite` and `node:sqlite` |
| MikroORM's SQLite package | `npm view @mikro-orm/sqlite@7.2.13 dependencies` | `better-sqlite3` 13.2.0 is a hard dependency, not a peer |
| A SQLite driver without a native addon | MikroORM "Usage with SQLite" page, "Using node:sqlite"; the 7.0 release post, "Pluggable SQLite dialects" | `@mikro-orm/sql` 7.2 ships a generic `SqliteDriver` and `NodeSqliteDialect` on `node:sqlite`; `bun:sqlite` needs a Kysely dialect. Read in the docs, not run |

**Checked by the spike (phase 0, 2026-12-05)**

The fifteen items this list held before the spike were run in tasks 0.1 to 0.8; the table under decision 20
("Spike result") gives each pass bar and number, and `evidence/spike/README.md` gives each run. In short:
MikroORM on PGlite, on Bun, and on a live MongoDB; the Better Auth adapter and its schema check; the reload
budget and check memory with 30 entities; both SQLite dialects with no native addon; one transaction per
invocation on SQLite; the savepoint cost; 100 writes beside readers; `update` and `delete` against Drizzle; the
upsert on MySQL; the migrator lock (MikroORM has none); Better Auth's `json`, array, `bigint` and numeric-id
fields.

**Still untested**

- MikroORM on a live Postgres with pgvector: the spike ran the vector column and HNSW index through MikroORM on
  PGlite only. Task 7.5 runs it before the release.
- The reload and memory budgets in the reference container; the spike measured on the host.
- Two nested calls started together on one transaction: both committed on SQLite and Postgres, but whether
  MikroORM queues sibling savepoints or the run was lucky is untested; task 2.5 queues them in RelKit.
- Better Auth on MongoDB (phase 7).

Cloudflare Workers was on the plan's list; the Docker change deletes that runtime, so it is not tested.

## Risks / Trade-offs

**Unknowns the spike settles** (all settled on 2026-12-05; decision 20, "Spike result")

| Risk | Why it matters | How the spike answers it |
| --- | --- | --- |
| Better Auth | `@relkit/better-auth` imports `@relkit/drizzle/server` internals. The MikroORM adapters for Better Auth are small community packages, and one states it cannot manage the schema | Generate entities for the core tables and the organization plugin, then run sign-up, sign-in and session against them with a RelKit-owned adapter built on Better Auth's `createAdapterFactory` |
| Node floor | MikroORM 7 needs Node 22.17+; RelKit declares 22.13+ | Decided: `engines.node` rises to 22.17. Run the Node 22 and 24 suites and record whether an older 22.x fails |
| Dev loop | Entity discovery adds work to each reload; the budget is 1 s at p95 for 100 functions | Add 30 entities to the benchmark app and compare reload p95 |
| Check memory | MikroORM's entity types are deep; the 1.0 criterion lets `relkit check` add at most 260 MiB to the peak memory of the project's own `tsc` | Measure that peak on the same benchmark app with its 30 entities |
| Bun | Every run so far used Node 22 | Run the ported example on Bun 1.3.10 with SQLite and Postgres |
| SQLite driver | Decided: the runtime's built-in driver, through `@mikro-orm/sql`'s `SqliteDriver` with `NodeSqliteDialect` on Node and a RelKit-owned dialect on Bun (decision 1). A `bun:sqlite` statement has no `reader` | Run both dialects with a commit, a rollback and a savepoint each; if one fails, the user decides on `better-sqlite3` |
| Savepoint per write | Two extra statements per write (decision 5) | Measure a write with and without its savepoint on SQLite and Postgres |
| Many savepoints in one transaction | Postgres keeps 64 subtransactions in its fast cache; past that, other sessions' reads slow down | Run 100 writes in one invocation beside concurrent readers, against the user's bar |
| Query speed | `update` and `delete` load the row and then write, each inside a savepoint: about four round trips where Drizzle needs one | Measure both against the Drizzle service on SQLite and Postgres, against the user's bar |
| Upsert | MikroORM's native upsert with `update` values that differ from `create` is unproven; MySQL cannot target one unique key | Run it on each database and record the MySQL limit |
| One copy of MikroORM | `relkit` and `@relkit/postgres` both carry MikroORM packages; two copies of the core would mean two metadata registries | Install the ported example with Bun, npm and pnpm and check that one copy of the core is loaded |
| Nested calls in savepoints | A nested call joins the caller's transaction | Run a nested call that fails, and two nested calls started together |
| MongoDB as Core | Nothing has run against a live MongoDB. Its transactions need a replica set, so rule 4 and rule 5 of decision 5 do not hold on a standalone server | Run the repository methods and a rollback against a single-node replica set |
| Embedded Postgres in tests | MikroORM on PGlite and PGlite on Bun are untested; it starts slower than SQLite | Run the ported example's tests on PGlite on Bun and Node, and record the start time |
| Transactions on SQLite | A write invocation holds the only write lock until it returns | Run two concurrent write invocations in the ported example |

**Costs that are certain**

- A breaking release for every app with a database → the changelog shows each before and after; query call
  sites keep working.
- Not zero dependencies yet: MikroORM core has none, but its SQL layer brings Kysely and each driver a database
  client → `relkit` carries the core and the SQL layer; a driver comes only with the RelKit package of its
  entry. An application that uses Postgres only for jobs installs the Postgres driver too, and never loads it.
- Two vocabularies: RelKit keeps `findMany` and `insert` where MikroORM says `find` and `create` → the docs list
  the methods, and say that the filter and option formats inside them are MikroORM's.
- Version coupling: MikroORM's types become part of `relkit/database`, so a MikroORM major release is a RelKit
  major release → `advanced` is Labs; RelKit pins the MikroORM version, and the application never names it.
- Scope of the edit: about 530 files, 156 of them in `apps/docs` → phases 5 to 7, each with its own gate.
- CI grows: MySQL, MongoDB, `mongot` and pgvector jobs on every pull request that touches them and every night
  on three runtimes (decision 22) → each runs only for the paths that need it; the 1.0 path grows with them.

**Other risks**

- One transaction per invocation keeps a transaction open while a handler waits on something slow → it opens
  at the first write, not at the start; agent functions and streaming routes default to
  `transaction: "per-call"`; `RELKIT_DB_LONG_TRANSACTION` names a transaction held too long; the docs say to
  write late.
- A handler catches a constraint error and goes on → each write runs in its own savepoint, so only that call
  is undone (decision 5). On MongoDB the invocation fails instead, with a coded error (decision 21).
- A handler writes a row and returns a declared error, and loses the row → the changelog and the docs say so;
  `transaction: "per-call"` keeps it (decision 5).
- A named entry whose variable is unset would open a second database service on the main database → the
  Docker change stops the start with `RELKIT_DATABASE_SHARED`.
- An invocation that writes holds a connection until it returns, and one entry can hold two pools → `pool`
  is an option, and the docs say how to count connections (decision 6).
- Two replicas migrate at once → the migrator holds a lock (decision 9).
- An old pgvector rejects the iterative scan → `RELKIT_DB_VECTOR_VERSION` (decision 12).
- A held send to a job service or another store is lost if the process crashes between the commit and the
  send → at most once, stated in the docs; only the same-entry Postgres path commits with the rows.
- A consumer could run before the commit → publishes and triggers follow the commit (decision 5, rule 10).
- A generated migration could drop RelKit's own tables → they are excluded from the diff, with a test
  (decision 9).
- Entities and the real schema could differ after a hand rewrite → `status --check` stops with
  `RELKIT_DB_SCHEMA_DRIFT` before anything is applied.
- Two nested calls that write at the same time run one after the other → documented; nested reads are not
  affected.
- A job send can fail after the commit → it is reported and recorded; the commit stands.
- Tests of MySQL and MongoDB applications need Docker running → the error names the two commands; SQLite and
  Postgres applications need nothing.
- An embedded Postgres can differ from the production version in small ways → `@relkit/testing` pins its
  version and the docs name it.
- MySQL cannot roll back schema changes, so a failed migration can stay half applied → the same limit exists
  with Drizzle today; the command reports which migration failed and never claims a rollback; the guide says
  so.
- The user's own applications on `0.12` or `0.13` get no warning → type and check errors name each
  replacement.

## Migration Plan

One breaking release after `0.13.0`. Order: the spike and its decision; approval; the core module; telemetry
parity; migrations; the dependents; the samples and the changelog; the removal of `@relkit/drizzle`, with the
MySQL and MongoDB drivers and their CI jobs added; the release. Until that removal both services sit side by
side in the repository, and no release ships both (decision 20). A phase starts only when the one before it passed. The Labs
capabilities of phase 9 ship in later releases, in any order. There is no window and no migration rule. Rollback is the previous version;
no database table is changed by the upgrade itself, only by a migration the developer runs.

## Open questions

Questions 1 and 2 block nothing in phases 2 to 8. Question 3, one result field for vector search, was answered
by the user on 2026-12-06 and is under "Decided". Fourteen
questions were answered by the user on 2026-12-04 and one, the page of another row shape, on 2026-12-05; they
are under "Decided". Two earlier questions of the plan were closed by evidence: the option names for view entities, and how Better Auth applies defaults.

1. **Statements in the waterfall.** The public trace API has no manual start and end, so statements are events
   on a span. Add an internal way to record a finished span so each statement gets its own bar?
2. **Read-your-own-writes.** Answered by the user on 2026-12-07; see "Decided" (phase 9).
The plan's question on MongoDB vector search timing is closed under "Decided".

## Decided

By the user on 2026-12-04:

- Drizzle is removed in the same release that adds `relkit/database`.
- No deprecation window, no `RELKIT_DEPRECATED_DRIZZLE` warning, no `relkit migrate` rule and no migration
  guide: RelKit is under heavy development and every API can change.
- Node floor: `engines.node` rises to 22.17.
- MikroORM is internal. A developer does not install or name anything from MikroORM; RelKit is the reference
  and the manager for it. RelKit's packages carry MikroORM and its drivers.
- SQLite uses the runtime's built-in driver, as today.
- A nested function call joins the caller's transaction, in a savepoint.
- A job trigger follows the commit; the run id is returned at once.
- Entity schemas are Standard Schema values with RelKit's `pick`, `omit`, `partial` and `extend`;
  `context.database.zodSchemas` is removed.
- Entity payloads are read from `Entity.schema`: `row`, `insert`, `update` and `id`, with `with` for a
  populated relation and the types `Row`, `Insert` and `Update`. The flat `Entity.insert` and `Entity.row` of
  the plan are not added.
- Raw SQL runs through ``database.query(sql`…`)``. `database.em` is not added: MikroORM's entity manager is
  reached through `entityManager(database)` of `relkit/database/advanced`, as Labs.
- Pagination is `page` and `perPage` on `findMany`, which then returns a page with the total. No paging
  method, no client-chosen filters or sorting, and no new client hook are added; the client sends `page` and
  `perPage` as ordinary input.
- The generated auth entities live in the database service.
- RelKit covers every database it names on MikroORM as Core, in the same release: SQLite, Postgres, MySQL and
  MongoDB. MongoDB was delayed only because Drizzle does not support it.
- Tests of a Postgres application run on an embedded Postgres, so a developer tests the full schema.
- Tests of MySQL and MongoDB applications run against the service of `compose.yaml`, on a fresh database for
  each test run.
- `extend` is the one way to add a repository method and to replace one. There is no `override` option; a
  replacement is a key of `extend` with the built-in method's name, and it calls `repo.<method>` for the
  built-in.
- Vector search is Core, on Postgres and MongoDB, and ships in the breaking release. The MongoDB path ships
  with the Postgres path, after it passes against a live MongoDB with `mongot` (task 7.6).
- `@relkit/effect-mq` is removed, with every dependent (decision 23). After the second review the removal
  moved to the Docker change; `drizzle-orm` and its patch leave the repository in this change's task 7.1.
- SQLite runs through `@mikro-orm/sql`'s `SqliteDriver`, never `@mikro-orm/sqlite`: `NodeSqliteDialect` on Node
  and a RelKit-owned `bun:sqlite` dialect on Bun, each provided by its runtime adapter (decision 1).
- Events and job runs follow the commit: on the same Postgres entry their rows are written through the
  invocation's transaction; every other publish and trigger is held in memory and sent after the commit, at
  most once; RelKit makes the run id, a UUIDv7, and passes it as the service's idempotency key (decision 5).
- `telemetry.database.longTransactionMs` defaults to 5000.
- The new codes `RELKIT_DB_UPSERT_KEY`, `RELKIT_DB_COMMIT_FAILED`, `RELKIT_DB_LONG_TRANSACTION` and
  `RELKIT_DB_MIGRATION_UNKNOWN` are added.
- An `upsert` whose `where` is not a unique key is a type error and a run-time error (decision 4).
- `outbox(database)` is exported from the root of `@relkit/postgres`; the `./drizzle` export is removed.
- `mysql()` and `@relkit/mysql` are added by this change, once, on MikroORM, reading `MYSQL_URL`, as Core. The
  Docker change does not add them.

By the user on 2026-12-04, after a second review ("apply all"):

- `update` and `delete` keep today's rule: their `where` is a primary or unique key (`RELKIT_DB_WRITE_KEY`).
- `undefined` in a read filter is dropped and `null` means `is null`. In a write filter it is an error
  (`RELKIT_DB_FILTER_UNDEFINED` on the bulk methods). The review proposed "dropped" for every method; writes
  were made an error so that an `undefined` value cannot widen a `deleteMany` to every row.
- A publish or trigger stored on a Postgres entry that a database of the invocation uses is a write: it
  opens the transaction and is never held in memory.
- MongoDB has no savepoint per write: a failed write fails the invocation (`RELKIT_DB_TRANSACTION_ABORTED`),
  and a nested call joins without a savepoint.
- MongoDB and its vector search are Core only if spike task 0.7 passes; else Labs.
- Every spike task has a pass bar and a way on when it fails (decision 20). The user sets the bars for the
  100-write run and for query speed.
- A read after a bulk method or `database.query` returns current values.
- `pool: { max }` on `postgres()` and `mysql()`.
- The migrator holds a database lock; the deployment page shows the one-command start for a host with no
  pre-deploy step.
- The start entry `server/start.js` applies the migrations of every `sqlite()` entry; the `Dockerfile` is the
  same for every kind of entry.
- `findNearest` checks for pgvector 0.8.0 (`RELKIT_DB_VECTOR_VERSION`) and sets the scan with `set local`.
- A declared error rolls back the writes, and the changelog says so; `defineEventFunction` takes
  `transaction`.
- Auth mapping rules for `bigint`, `json`, the array types, numeric ids and other `onDelete` values; a type
  with no rule fails the generator (`RELKIT_AUTH_FIELD_UNSUPPORTED`). A request to `/api/auth` has its own
  session.
- Entity schemas take an ISO 8601 string for a date on input and give a `Date`.
- Both services stay side by side in the repository until task 7.1, and a sample moves in the task whose
  gate needs it.
- `@relkit/effect-mq` is removed by the Docker change.

By the user on 2026-12-05, before the spike runs:

- The bar of the 100-write run (task 0.5): the readers' p95 with a savepoint per write is at most 1.2 times the
  p95 without (at most 20% slower).
- The bar of query speed (task 0.5): MikroORM `update` and `delete` medians are at most 2 times today's Drizzle
  service, on SQLite and on Postgres.

By the user on 2026-12-05, after the spike result (task 1.1):

- The user approved this change and the Core and Labs split of decision 19 on 2026-12-05, on condition that
  the spike ends in a go. Task 0.9 recorded go the same day (decision 20, "Spike result"), so the approval
  holds: MongoDB and its vector search stay Core, and the Labs rows are `relkit/database/advanced`, replicas
  and `database: "read"`, views, filters, hooks and the audit trail.
- Open question 4, a page of another row shape: `Entity.schema.page` is also callable with any row schema, for
  example `Entity.schema.page(Entity.schema.row.pick(...))` (decision 7).

Decided by the lead under the owner's delegation, 2026-12-05 (task 1.1):

- `Entity.schema.page(rowSchema)` takes any Standard Schema value for one row, not only one derived from the
  entity's `schema.row`; its type is `Page<typeof Entity, Row>`, and it converts to JSON Schema when the row
  schema does (decision 7).

Decided by the lead under the owner's delegation, 2026-12-05 (phase 2):

- `update` and `upsert` are one `… returning` statement on Postgres and SQLite: MikroORM 7.2.13's query
  builder does have `returning()` for `update` and `insert … on conflict`, so the spike's two statements were
  not needed (task 2.3 counts them in its tests). `delete` stays a read and a delete, which the spike measured at
  0.97× Drizzle on Postgres, because the builder adds no `returning` to a `delete`.
- `examples/data-model` keeps `drizzle.config.ts` and its Drizzle tables only as the source of
  `tests/migrations.test.ts` until `relkit db migrate` replaces them in task 4.1; its service and functions run
  on the new module from task 2.3, with `columns: "preserve"` on the tables the Drizzle migrations created.
- Inside a relation cycle, an entity's own `extend` cannot read its row fields in a replacement or an added
  method: TypeScript infers the method while the entity's type is still being inferred. Such methods go in the
  service-level `extend` of `defineDatabase`, which types them once every entity exists; an entity outside a
  cycle keeps them on the entity. The tests and the docs show both.
- `sql` builds the text with `?` placeholders and the parameter list itself, and `database.query` passes both
  to MikroORM's `execute`, which binds them on SQLite and Postgres (task 2.7); MikroORM's own `sql` helper
  is not used, so a statement's text is the same on every driver.
- `relkit/database/advanced` exports `entityManager(database)` and MikroORM's API as one namespace, `orm`
  (`orm.QueryBuilder`, `orm.raw`), instead of re-exporting every MikroORM name at the top level: the
  generated API reference documents two names, and an application's imports from MikroORM stay visible
  as `orm.` (task 2.7).
- An entity file, `entities/*.entity.ts` directly under a service's root, is part of that service's public
  surface beside `service.ts`: routes and other services import it for `Entity.schema` and the row types,
  as decision 7's examples do (task 2.8). The service file still exports only the database service.
- `relkit/database/advanced` is a Labs subpath of the Core `relkit` package: its files carry `@experimental`,
  and `scripts/maturity-features.ts` lists them in `LABS_SOURCES_IN_CORE`, so the maturity check allows the
  tag there and nowhere else in a Core package (task 2.7; task 7.7 adds its row to the table).
- The scope policy no longer forbids the words `entity` and `relation`: this change makes entities and
  their relations part of RelKit (task 2.9).
- A held trigger returns a `RunHandle` whose `runId` is the UUIDv7 at once (task 2.6; it replaces the
  earlier handle with an `id` and waiting methods).
- Each runtime adapter exports its SQLite dialect from its own subpath, `relkit/runtime/bun/sqlite` and
  `relkit/runtime/node/sqlite`, so loading the runtime adapter loads no Kysely or ORM code.

Decided by the lead under the owner's delegation, 2026-12-05 (tasks 2.6 and 2.13):

- Triggers are held in the jobs runtime, not around `context.jobs`: the generated server gives each jobs
  runtime a `holdSubmission`, and `submitTask` and `submitJob` consult it, so `context.jobs` and a task's or
  job's own `trigger` through the ambient runtime are held alike. The input and options are validated at
  once, so a bad trigger fails in the handler; only the native submission waits for the commit.
- The run id goes to the job service as `NativeSubmission.runId` and as the idempotency key. Postgres stores
  it as `run_id` (on another entry); Inngest sends it as the event id, so the event and its run are named by
  it; Trigger.dev takes it as the idempotency key and the `relkitRunId` metadata, and makes its own run id,
  so on Trigger.dev the RelKit id finds the run through that key and metadata, not as Trigger.dev's run id.
- The publish record is a runtime log record per held publish or trigger, `component: "runtime.database"`,
  with `kind`, `id`, `target` and `outcome`: `sent`, `dropped` or `failed` (a failure also carries
  `RELKIT_DB_HELD_SEND_FAILED`). The `relkit.event.<id>.publish` span ends before the commit, so it cannot
  carry the outcome itself.
- A nested call keeps its own held sends: they move to the caller when it commits and are dropped, and
  recorded as dropped, when it rolls back. In the generated server a publish or a trigger finds its call's
  own invocation by the running invocation id, and a call nested in a nested call joins that call, not the
  top-level invocation (2026-12-06).
- The generated server imports the Postgres driver of `relkit/database` by a specifier the bundler does not
  follow, so an application without `@relkit/postgres` builds; a Postgres application lists it as a
  production dependency, which the image installs (2026-12-06).
- RelKit has no Redis event provider: Redis carries realtime channels, whose `trigger` returns a checkpoint
  that exists only once the message is sent, so channel triggers are not held. The held path does not depend
  on the provider, and is proven on a SQLite database, against Inngest's dev server and Trigger.dev Cloud's dev environment.
- On the invocation's Postgres entry, a job run is written by `prepareSubmit` of `@relkit/postgres`: one
  insert with `?` placeholders that also returns the run already holding the dedupe key, run on the
  invocation's session. Under `transaction: "per-call"` there is no invocation transaction, so a publish or a
  trigger on that entry goes through the provider's own connection and commits at once, after the write
  before it, and stays when the handler fails, as each write does.

Decided by the lead under the owner's delegation, 2026-12-06 (phase 3, telemetry parity):

- Database spans are started through `frameworkTrace.span` from the repositories, `database.query` and
  `transaction`, with kind `client`; the execution metrics come from `observeExecution` on the Effect
  instrumentation the server passes to the activation, as Drizzle's did. A span never captures a call's
  result; a failure is traced as `database.<op> failed` (with its `RELKIT_DB_*` code when it has one).
- The existing Inspector database-call tests are the Inspector's unit tests (`apps/inspector/lib`), which
  classify a span as a database call by its `relkit.database.` prefix; they run unchanged.
- The `db.*` attributes (`db.system.name`, `db.namespace`, `db.collection.name`, `db.operation.name`) are set
  on the span beside RelKit's own, so the OTLP exporter needs no mapping step.
- `relkit.database.target` is always `primary`: the module opens no replica yet.
- A custom method is labelled `extension`; the built-ins it calls get spans of their own beneath it. An
  `extend` method that replaces a built-in keeps the built-in's label.
- Single-row writes record `creates`, `updates` or `deletes` as span attributes; `upsert`, the bulk methods and
  `database.query` record `rows` (for `database.query`, the number of rows it returns). The execution
  metric counts calls; change counts are not metrics.
- RelKit's MikroORM logger reports every namespace disabled, whatever the debug mode or a call's logging
  options say, and prints nothing; statements reach it through `logQuery`, which MikroORM calls for every
  statement. Slow statements are detected there too, not through MikroORM's slow-query logger.
- In `development-redacted` mode a statement event carries its parameters' types (`string, number, null`),
  never their values: positional parameters have no field name the redaction keys could match, and the
  synthetic-secret gate holds in every mode.
- A read takes `label`; the statements of the call carry it as `relkit.database.label`. Writes take no label
  in this version.
- The repeated-statement diagnostic is `RELKIT_DB_REPEATED_STATEMENT`, a `warn` record that fires once per
  statement shape when one invocation runs it more than 10 times; transaction control statements do not
  count. The limit is not configurable in this version.
- `telemetry.database` sits in RelKit's telemetry configuration beside `redaction` and `exporters`, so
  `defineApp`'s normalization and the graph validator check it with one rule: `statements` is `"off"` or
  `"text"`, `slowQueryMs` an integer from 0 to 3,600,000, `maxStatementsPerSpan` an integer from 0 to 1000 and
  `longTransactionMs` an integer from 1 to 3,600,000; an unknown option is rejected. Before this, the
  normalizer rejected the `database` key, so phase 2's `longTransactionMs` could not be set.
- A failed database call sets `relkit.outcome` (`provider-failure` with a `RELKIT_DB_*` code, else
  `defect`) and `error.message` (`database.<op> failed`) on its span, since exporters and the Inspector read
  the status from those attributes, not the span's exit. An explicit `transaction` rolled back by a throw is
  such a failure. The invocation's own transaction is not: a rollback after a failed handler keeps an ok
  status with `relkit.database.outcome` `rollback`, as the handler's failure is on the function span; only a
  failed commit is an error. `relkit dev` checks `telemetry.database` with the same shape before the
  configuration owner's rule; `relkit build` and `start` read it from `defineApp` at runtime.

Decided by the lead under the owner's delegation, 2026-12-06 (phase 4, migrations):

- `relkit db migrate create | up | down | status` run in a worker, as `relkit db migrate` did, through
  `relkit/database/migrations` of the application's own `relkit`: it opens the service as the server does and
  registers MikroORM's Migrator on that instance. The bare `relkit db migrate [--config]` keeps running
  drizzle-kit for applications that still use `@relkit/drizzle` until task 7.1 deletes both; the templates
  and generated projects move in 5.9.
- The worker finds a service as a `service.ts` under `src/services/<name>` or `src/<name>` that declares one
  with `defineDatabase`; `--database` names it by its folder.
- Migration files are TypeScript classes that import `Migration` from `relkit/database/migrations`, so an
  application needs no MikroORM package; the snapshot is `.snapshot.json` in the folder, written only by
  `create` (`snapshotOnMigrate: false`), so `up` and `down` never write files. The log is MikroORM's
  `mikro_orm_migrations` table.
- `status --check` fails with `RELKIT_DB_MIGRATION_PENDING` for a pending migration and with
  `RELKIT_DB_SCHEMA_DRIFT` when the entities differ from the snapshot; both exit 1.
- The gate of 4.1 runs `examples/data-model` on SQLite, its only entry; Postgres runs in the CLI's own test
  (`packages/cli/tests/database/database-migrate.test.ts`), since a migration's SQL belongs to one dialect.
  `examples/data-model`'s first migration was written with `create --initial` on an empty database.
- `create --initial` on a folder that already holds its first migration (a sample, or a teammate's) records
  that migration as applied when every entity's table exists, writes nothing, and refuses when only some
  exist; with an empty folder it is MikroORM's own initial migration. This is how a database created by the
  old Drizzle migrations adopts the committed first migration without running it twice.
- The compiler lists each `relkit/database` service's migration files in the runtime manifest as
  `databaseMigrations` (only when a service has some), importing them, so a build carries them. A new
  migration file reaches a running `relkit dev` with the next compile, not by itself.
- The server checks the migrations in the initialize step of the default `database` resource, on each
  service's own connection, and only then marks the `database` area ready. Reading the log creates an empty
  `mikro_orm_migrations` table when it is missing; that is not a migration. `relkit dev` runs the same
  generated server entry as a build, so the check is the same; it was verified on a built server.

- The bundled server exports `migrateRelkitDatabases`; `server/migrate.js` calls it for every service and
  `server/start.js` for `sqlite()` entries only, then starts the server. Its JSON result is that of
  `relkit db migrate up` with one `databases` entry per service (`database`, `dialect`, `applied`); exits 2 for
  configuration and 1 for a failed migration. The `Dockerfile` of `relkit docker` is unchanged: its image
  already starts with `server/start.js`.
- "Two migrate entries started together apply each migration once" is proven on Postgres through
  `openMigrations(...).up()` in two connections at once (`integrations/packages/postgres/tests/database-migrations.test.ts`),
  the path `applyMigrations` and so `server/migrate.js` take; not with two `migrate.js` processes.

- `relkit db migrate` hands MikroORM the migration classes it loaded in its history check as a list, rather
  than letting MikroORM glob the folder: MikroORM globs with `withFileTypes`, which Bun 1.3.10's `fs.glob`
  lacks, unless the optional `tinyglobby` is installed, which an application's install does not have (found
  by the image test of 4.7). A build lists its migrations anyway.
- The image test of 4.7 starts a new container after the migrate entry ran: the server checks migrations
  at startup only, so a running not-ready server turns ready on its next start.

- On Postgres, `up` and `down` take `pg_advisory_xact_lock` in one transaction and run the migrations in it.
  MySQL and MongoDB add their lock with their packages (7.2, 7.3).

By the user on 2026-12-06 ("Yes, impacted only"):

- The gate of task 5.10 is the impacted suites that `scripts/ci-scope-table.ts` selects for the changed
  paths (the `docs` and `packaging` groups for the docs), run locally; `bun run prepush:full` runs once,
  on GitHub CI, before the change merges.

Decided by the lead under the owner's delegation, 2026-12-06 (phase 5, dependents):

- A generated auth entity names each field by Better Auth's `fieldName` (its column), so the keys the
  adapter receives are the entity's; a reference is a `belongsTo` under that same name (`userId`), its
  inverse a `hasMany` named `<model>s` (`<model><Field>s` when one model references the target twice);
  `authEntities` keys repositories `auth<Model>s`. Table `indexes` keep their columns, not their names,
  since entity options take unnamed lists. `RelationOnDelete` gains `"set default"`.
- The header hash is eight hex digits of SHA-256 over the tables and the id rule in canonical form. The
  stale check renders the config again and reads the generated file back by its fixed layout to list
  what is missing; it starts the auth worker only when the app has a Better Auth config and a
  `relkit/database` service.
- `relkit add auth <name>` and `relkit remove auth <name>` edit the config's text (the import from
  `better-auth/plugins` and `plugins: [...]`); the first generate registers `...authEntities` in the
  database service. Migrations are named `auth`, `auth_<plugin>` and `auth_remove_<plugin>`; the
  commands apply nothing. On a `sqlite()` entry `server/start.js` still applies every pending
  migration at start, a removal included, as decided for SQLite. The argument is named `name`, since
  the scope policy forbids `plugin` as a command or argument name.
- RelKit's Better Auth adapter is `relkitAuthDatabase(current)`, exported from
  `@relkit/better-auth/drizzle` until task 7.1 renames that subpath; it reaches tables through
  `databaseTables` of `relkit/database/server`, declares `transaction: false`, and loads
  `@better-auth/core/db/internal` from beside the installed `better-auth` so the schema check registers
  in Better Auth's own module. `@relkit/better-auth` still imports its tracing helpers from
  `@relkit/drizzle/server`, so an auth application keeps `@relkit/drizzle` installed until 7.1.
- `tests/core-app` keeps events and jobs on its Postgres `default` entry and puts the auth tables on an
  `auth: sqlite()` entry. The generated-host integration suite copies a frozen Drizzle auth sample
  (`tests/integration/database/fixtures/drizzle-auth`) until 7.1.
- `@relkit/testing` starts one PGlite per test database rather than one per test file; the kind comes
  from the service's entry; a `mysql()` entry has no test database yet.
- `@relkit/postgres` may import `relkit/database` (its outbox) in the boundary rules.
- `relkit add database --driver sqlite` writes `sqlite({ path: "./.relkit/state/app.sqlite" })`: an
  authored path is not overridden by `DATABASE_PATH`, so the commands run with no variable set.
  `relkit add auth` on a `relkit/database` service adds the next step `relkit auth generate`; without a
  database service it still creates a Drizzle database until 7.1.
- The Inspector keys an entity's map node by repository name, as `uses-table` edges name it; the
  Database page reads the graph; a trace's Database section reads named span attributes only.
- The release inventories (`release-plan.ts`, `scope-policy.ts`, `metrics/packages.ts`, the portability
  baseline, the dependency policies) keep `@relkit/drizzle` while the package exists and lose it in 7.1;
  the database suites of `runtime-features.sh` come with task 7.9. The packed Postgres consumer now
  checks the declarations of `relkit/database` and `@relkit/postgres` instead of Drizzle's.
- Tests of the Drizzle service itself (its activation, the Drizzle auth admission, the Drizzle path of
  `relkit add auth`, the catalog rows of `drizzle-orm`) stay until 7.1 deletes the package.

Decided by the lead under the owner's delegation, 2026-12-06 (phase 6, samples):

- A sample's "existing database" is the one its pre-change code produces: data-model's and auth's are
  created by their Drizzle migration folders with `drizzle-kit migrate` (a real `__drizzle_migrations`
  log), seeded with rows and copied before adoption; their `.relkit` holds no database file. Commerce
  had no migration history, only raw `create table` statements, and its local
  `.relkit/commerce.sqlite` is adopted in place after a copy. That file held `users` and
  `announcements` but none of the auth tables, which 5.1 moved into the initial migration, so
  adoption refuses it by name; the four auth tables are created with that migration's own
  statements, then `create --initial` records it. Rehearsed first on a seeded copy.
- Commerce's `database` entry reads `DATABASE_PATH`, and its `env.ts` default does not reach the entry,
  so its `dev`, `db:generate` and `db:migrate` scripts set `${DATABASE_PATH:-.relkit/commerce.sqlite}`.
  An authored `sqlite({ path })` is not used: the variable could no longer point the tests elsewhere.
- Adoption is proved on those databases, outside the repository: counts and a content hash of every
  table, and the `__drizzle_migrations` rows, are equal before and after; `mikro_orm_migrations` holds
  exactly the first migration; a following `up` applies nothing; `status --check` passes; a dev server
  on that database reports ready, and the copy taken before adoption reports
  `RELKIT_DB_MIGRATION_PENDING`. Raw evidence stays in the session notes, not in the repository.
- data-model's leftover Drizzle schema, `drizzle.config.ts` and `drizzle-*` dependencies are deleted by
  task 7.1 with the rest of Drizzle; the Drizzle migration folders stay as history (decision 16).
- The Drizzle auth schema stored Better Auth's dates as `integer({ mode: "timestamp" })`, in seconds;
  MikroORM reads and writes SQLite dates in milliseconds. Adopted as it is, an old user reads as created
  in 1970 and Better Auth deletes every old session as expired at its first lookup. `examples/auth`
  therefore carries a hand-written migration, `drizzle_timestamps`, after the initial one: it multiplies
  each date column by 1000 where the value is an integer below 100000000000 (seconds), so a database
  created by the migrations, which already holds milliseconds, is unchanged. Verified live: after it,
  the old session cookie resolves and the old password signs in with the right dates. The changelog
  states the rule for any application adopting such a database.
- The only names of `examples/auth-drizzle` left outside the historical records are this change's own
  documents, its source plan in `plans/`, and the package name of the frozen fixture
  `tests/integration/database/fixtures/drizzle-auth`, which task 7.1 deletes.
- The changelog entry is a hand-written section of `## Unreleased` in `CHANGELOG.md`, after the Docker
  change's table, whose `defineDrizzleService` row now points at `defineDatabase`; `renderChangelog` keeps
  that body when the release is cut. Its rows name every public export of `@relkit/drizzle` and its four
  subpaths, `@relkit/postgres/drizzle`, `@relkit/testing/drizzle` and `@relkit/better-auth/drizzle`; the
  check was a script over those entry points' export lists. Two rows hold only when later tasks land:
  `mysql()` (task 7.2) and `@relkit/better-auth/drizzle` → `@relkit/better-auth` (task 7.1 must move
  `relkitAuthDatabase` to the root).
- The entry states the `"per-call"` default as the code has it, agent functions only
  (`transactionModeOf`). Decision 5 and the transactions docs page also name streaming routes, and the
  spike table names functions on a `sqlite()` entry; neither is implemented. Left for the lead.
- An adopted database keeps the constraint names Drizzle gave it (`membership_identity`), which the
  MikroORM snapshot names differently; `status --check` compares the entities with the snapshot, so it
  cannot see this. A later migration that drops such a constraint by name must use the adopted name.

Decided by the lead under the owner's delegation, 2026-12-05, to revisit (spike task 0.9):

- On a `mysql()` entry, `upsert` fails with `RELKIT_DB_UPSERT_KEY` at run time when `create` sets a primary or
  unique column outside the `where` key, because MySQL's `on duplicate key update` acts on whichever unique
  index conflicts (decision 4).
- Absent `references.onDelete` in a Better Auth field maps to `cascade`; `string[]` and `number[]` map to
  `t.json()` with the adapter's `supportsArrays: true`; table `indexes` map to entity indexes (decision 10).
- RelKit keeps one connection per `sqlite()` entry per process and sets `busy_timeout` on it (decision 1).
- `skipTables` from the Postgres entry's table prefix and `ignoreSchema: ["drizzle"]` keep RelKit's tables
  and Drizzle's history out of every diff; the migrator lock is RelKit's own (decision 9).
- The embedded Postgres of `@relkit/testing` is `@mikro-orm/pglite` with `@electric-sql/pglite-pgvector`,
  started once per test file (decision 14).

By the user on 2026-12-06 (open question 3):

- Vector search returns each database's own result field, with no conversion. A Postgres row from
  `findNearest` carries `distance`, lower is closer; a MongoDB row carries `score`, higher is closer. The
  types say which: a repository on a Postgres entry returns `Row & { distance: number }`, one on a MongoDB
  entry `Row & { score: number }`, and the guide states both directions.

Decided by the lead under the owner's delegation, 2026-12-06 (phase 7):

- The removal search of task 7.1 also exempts, beside the historical records of decision 18: `docs/adr`,
  `docs/bug-fix-reports.md` (an index of past reports), dated blog posts, pending changesets, this change's own
  folder and `openspec/PROGRESS.md`, `plans/`, the redirect from the old API page, the samples' applied
  migration `drizzle_timestamps` with its test and README, and the code, tests and generated docs that adopt a
  Drizzle-created database (`__drizzle_migrations`, the `drizzle` schema), and the removed-package hint of
  `relkit check` that names `defineDatabase` when code still imports `@relkit/drizzle` (with its test). `bun.lock` keeps
  `@better-auth/drizzle-adapter`, a dependency of `better-auth` itself, so "no `drizzle-*` package" holds for
  RelKit's own dependencies only.
- `create-relkit`'s dependency-patch mechanism goes with the Drizzle patch, its only user.
- The `sqlite-conformance` suite ran a module of `packages/drizzle`, so it goes with the package; the SQLite
  database module is covered by the examples' Bun and Node tests until task 7.7 names its suites.
- The Drizzle-only lifecycle probes of the generated host (ownership, descendants, nested auth) are deleted,
  not rewritten.
- `@relkit/mysql` is an integration package like `@relkit/postgres`: its root exports `mysql()` and
  `./database` the driver; its maturity row is "MySQL database", tested by
  `tests/conformance/mysql-conformance.ts` on Bun, Node 22 and Node 24 (suite `mysql-conformance`), and the
  `mysql-backend` job of `checks.yml` runs its `bun test` suites. A data-model copy on MySQL was also
  migrated, built and served through the CLI on the three runtimes (local proof, not a repository test).
- Migrations on MySQL take `get_lock('relkit.migrations')` on the connection of the run, since its schema
  statements commit at once and cannot hold a transaction-scoped lock; a failed migration's message says
  that its earlier statements stay applied on MySQL.
- `relkit check` maps an unresolved import of `@relkit/postgres` or `@relkit/mysql` to
  `RELKIT_DB_DEPENDENCY`, and an import of `@relkit/drizzle` names `defineDatabase` as its replacement.
- Vector columns use RelKit's own MikroORM type (the text form `[1,2,3]`, `vector(n)` or `halfvec(n)`)
  instead of the `pgvector` npm package: the conversion is all the package would add, and it keeps
  `@relkit/postgres` and the embedded test Postgres free of another dependency. MikroORM's `Type` is passed
  in when the service opens, so entity files still load without the ORM.
- `findNearest` binds the query vector as a parameter: MikroORM's `raw()` inlined it into the statement
  text, which the statement records would have kept. `limit` defaults to 10 (at most 1,000).
  `RELKIT_DB_VECTOR_FIELD` covers a field that is not an indexed vector, a vector of the wrong length and a
  non-Postgres entry; an entity with a vector field on SQLite or MySQL fails when its service opens.
- (Superseded on 2026-12-07, below.) The vector index is created in the migration's transaction. A concurrent build (rule 5) is deferred: the
  Postgres migration lock holds every migration in one transaction (decision 9), and moving it to a
  session-level lock is its own change. The guide says the build blocks writes.
- data-model's Node migrate-entry test failed under `bun run test` because the Bun user agent hands a Node CLI
  over to Bun, which writes a Bun-target build; it was not a missing `ws` dependency. The Node leg sets
  `RELKIT_BUN_HANDOFF=0`, as the other Node-leg tests do.

Decided by the lead under the owner's delegation, 2026-12-07 (phase 7, MongoDB and the 7.5 gaps):

- The Postgres migration lock is a session lock, `pg_advisory_lock(hashtext('relkit.migrations'))`, held on
  one pinned pooled connection outside any transaction while the migrations run on others. Each migration
  runs in its own transaction there (MikroORM's `allOrNothing: false`), and a non-transactional one outside
  any, so a failed migration stops the run with the ones before it applied and recorded. This replaces the
  one-transaction run of decision 9 on Postgres; MySQL keeps its `get_lock` and SQLite its single process.
  The run needs two pooled connections, which the default pool has.
- The migration generator builds an HNSW index with `create index concurrently` and marks that migration
  non-transactional (`isTransactional()` returns `false`), which closes rule 5 of decision 12. `createSchema`
  for tests still builds it in place.
- MongoDB is a second backend inside `relkit/database`, beside the SQL one: the dialect `mongo`, its own
  invocation session (`mongo-session.ts`: no savepoints, decision 21), upsert (`repository-mongo.ts`),
  `findNearest` (`vector-mongo.ts`) and the replica-set check at start (`mongo-activation.ts`). The SQL
  repositories are shared: the methods they call (`find`, `count`, `create`/`flush`, `insertMany`,
  `nativeUpdate`, `nativeDelete`) exist on MikroORM's MongoDB entity manager too; `update` reads the
  document back as on MySQL. The SQL path is unchanged.
- Entities of a `mongo()` entry declare `t.id("objectId")`, a new key kind typed `string`: MongoDB's
  `_id` ObjectId, returned as its 24-character hex string under the field's name. Plain `t.id()` stays the
  SQL auto-increment integer, so an entity with it is refused on a `mongo()` entry, and an ObjectId key is
  refused on a SQL entry, both when the service opens; the types never claim a number where MongoDB returns
  a string. The same key type says which row `findNearest` returns (`NearestRow<E>`): `score` for an
  entity with an ObjectId key, `distance` otherwise, as decided on 2026-12-06.
- A failed write, or an explicit `transaction` callback that failed after a write, aborts a MongoDB
  invocation: later writes fail at once and the commit rolls back and fails with
  `RELKIT_DB_TRANSACTION_ABORTED`. A nested call runs on its caller's session; its failure after a write
  aborts the caller. Outside an invocation a nested `transaction` joins the open one.
- A `mongo()` entry whose server answers `hello` without `setName` (and is not a `mongos`) is refused with
  `RELKIT_DB_TRANSACTIONS_REQUIRED`, naming the entry; the application does not become ready.
- `upsert` on MongoDB reads the key first: an existing document gets `update`, and a missing one is inserted
  by `updateOne` with `upsert: true` and only `$setOnInsert`, so `create`'s values win on insert as on SQL
  (MongoDB refuses one field in both `$set` and `$setOnInsert`).
- `database.query` on a `mongo()` entry fails with the new code `RELKIT_DB_QUERY_DIALECT`. Better Auth on
  a MongoDB service fails at its first table access, at start, with `RELKIT_AUTH_CONFIG` saying it needs a
  SQL database (the "or" of task 7.3); its entities would also be refused for their key.
- MongoDB migrations use MikroORM's `@mikro-orm/migrations-mongodb`, carried by `@relkit/mongodb`, which
  `relkit/database` reaches through the driver module (`DriverModule.migrations`), so `relkit` loads no
  MongoDB package. Files import `Migration` from `@relkit/mongodb/migrations` and run outside a
  transaction (MongoDB builds indexes outside one). `up` first runs MikroORM's `ensureIndexes`, since no
  migration writes the entities' unique and plain indexes. A lock document `relkit.migrations` in
  `relkit_locks`, with a ten-minute expiry, serializes concurrent runs. `drift` is true while a vector index
  has no migration that creates it.
- Vector search on MongoDB: the search index is named `<collection>_<field>_vector`, with `filterBy` as
  `filter` fields; `create` writes `createSearchIndex` (which polls `listSearchIndexes` until `queryable`)
  for each vector index no migration file names yet. `findNearest` runs `$vectorSearch` on the driver's
  collection outside the invocation's transaction (the index sees committed documents only), so no
  statement record holds the vector; `numCandidates` is twenty times the limit, at most 10,000. The
  `filterBy` rule is checked when `findNearest` runs, with `RELKIT_DB_VECTOR_FIELD`, not by `relkit check`:
  the filter is a run-time value.
- The `compose.yaml` service of a `mongo()` entry is `mongodb/mongodb-atlas-local` (pinned), which is a
  single-node replica set with `mongot`, so one service gives transactions and vector search in
  development (decision 15: evaluation only). CI runs `mongo:8.0` as a replica set for the MongoDB suites
  and the `atlas-local` image for the vector suite.
- `@relkit/testing` opens a `mongo()` entry on a fresh `relkit_test_…` database of the replica set of
  `MONGO_URL`, dropped after the test (task 7.4).
- Task 7.9's "each job passes on a pull request" and "a nightly dispatch passes on all three runtimes" are
  checked by the end-of-change CI run on GitHub, as the user decided on 2026-12-06 (full gates run once,
  on GitHub CI, at the end). The task is checked when the workflow lint, `ci-local --list` and the nightly
  selection pass locally; the GitHub run belongs to phase 8 (task 8.2 and the release pull request).
- A `relkit build` bundles MikroORM's core, while `@relkit/mongodb/database`, loaded at run time, brings
  the driver with its own copy. The bundled core then missed the driver's ObjectId (a required `_id` on
  insert, ObjectId objects in rows): `_id` is marked generated, and rows turn ObjectIds into hex strings.
  Proven through `relkit build`, `server/migrate.js` and `server/index.js` on the three runtimes.

By the user on 2026-12-07 (open question 2), in their words: "apply best practices not just small fix or
temp fix. a production fix that developers can rely on". Read-your-writes is causal consistency, not a
fixed time window:

- Within one invocation, every read after the invocation's first write goes to the primary.
- Across requests, on commit RelKit records the write's position: Postgres the WAL LSN
  (`pg_current_wal_lsn()`), MySQL the GTID set, MongoDB the session's `operationTime` / cluster time. It
  returns it to the caller as a causal token: a response header and a cookie that the generated client
  sends back automatically.
- A read function routes to a replica only when that replica has replayed past the token (Postgres
  `pg_last_wal_replay_lsn()`, MySQL `WAIT_FOR_EXECUTED_GTID_SET` with a short timeout, MongoDB a causally
  consistent session with `afterClusterTime`). Otherwise it reads from the primary.
- A function can opt out with `consistency: "eventual"`, and a bounded wait setting says how long a read
  waits for a replica to catch up before it reads from the primary.
- The `target` span attribute records which entry served each read, with the decision reason.
- It is tested with a real primary and replica pair in Docker (Postgres streaming replication, a MySQL
  replica, a MongoDB replica set): a write followed by a read in the next request returns the written row
  while the replica lags (replay paused), and the read goes to the replica once it has caught up.
- SQLite has no replicas, so `replicas` on a `sqlite()` entry is a type error.

Decided by the lead under the owner's delegation, 2026-12-07 (phase 9, filters):

- Filters are MikroORM filters on the entity's schema, so MikroORM applies them to `find`, `count`, the
  pages and every relation load (`populate`), and to `nativeUpdate` and `nativeDelete`. The two statements
  RelKit builds itself, `update … returning` and `findNearest`, add the active filters' conditions to
  their `where`.
- A filter's `where` is an object or a callback of its params. Params come from
  `database.withFilters({ tenant: { … } })`, which returns the same database on the same session and
  transaction, or from a read's `filters`. `false` turns a filter off and `true` on, for that call.
- A callback filter that is on without params fails closed with `RELKIT_DB_FILTER_PARAMS` before any
  statement runs, including through a relation load, rather than reading every tenant's rows.
- Inserts, the insert and the key match of `upsert`, and `database.query` are not filtered; the guide
  says so.
- The Labs members carry `@experimental` in files the Core package shares with them
  (`define-entity.types.ts`, `define-database.types.ts`); those files and the Labs-only sources are
  listed in `LABS_SOURCES_BY_FEATURE` (task 9.5), and the maturity table gets a Labs row with no package of its own
  ("Database filters"), since `relkit/database` stays Core.
- The Tier 1 proof of the Labs capabilities is `packages/relkit/tests/database/conformance/labs-conformance.ts`,
  run on the built package with `bun` and `node --experimental-strip-types` (Node 22 and Node 24), each on
  the runtime's own SQLite driver.

Decided by the lead under the owner's delegation, 2026-12-07 (phase 9, read replicas):

- Each replica is its own MikroORM instance, opened with the primary's driver and pool settings and
  sharing the primary's entity schemas, so a read function's entity manager runs on exactly the
  replica whose position was checked. MikroORM's own `replicas` option picks a random replica per
  query, so it cannot honor a position check, and it is not used.
- The route is chosen once per invocation, at its first read: `write-function`, `no-replica`,
  `eventual`, `no-token`, `caught-up` or `replica-behind`. With several replicas, each is checked
  at once and the first that has the position serves the reads.
- A write function reads and writes on the primary for its whole invocation, which meets "every read
  after the first write goes to the primary" and keeps its reads before the first write consistent
  with what it then writes.
- The position is read on the primary after the commit (`pg_current_wal_lsn()`,
  `@@global.gtid_executed`, the `operationTime` of a `ping`), which is at or after the commit; a
  position that cannot be read is recorded as `unknown`, which no replica matches, so the next read
  goes to the primary.
- MongoDB compares the secondary's applied optime, `lastWrite.opTime` of `hello`, with the token,
  polled within the bounded wait like Postgres. A read with `afterClusterTime` under a small
  `maxTimeMS` failed with `MaxTimeMSExpired` at 1–2 ms on a caught-up secondary (measured on
  `mongo:8.0`), so it could not serve as the no-wait check; `hello` needs no role. A replica URL
  names one secondary with `directConnection=true&readPreference=secondary`.
- MySQL with an empty GTID set (GTIDs off) has no position, so reads after a write go to the primary.
- The bounded wait is `replicaWaitMs` on the entry, 0 by default (one check) and at most 5000.
- The token is `v1.` and the base64url JSON of positions by entry, in the `relkit-causal-token`
  response header and an HTTP-only, `SameSite=Lax` cookie `relkit_causal` (`Secure` on HTTPS). A
  request reads the header first, then the cookie. A malformed token is ignored. The generated
  client (`@relkit/client`) keeps the latest header and sends it on its next requests.
- A function called by a read function joins its read-only session. A read function with
  `transaction: "per-call"` (a streaming output) has no invocation session and reads from the
  primary.
- The lag tests are the replica conformance scripts of `@relkit/postgres`, `@relkit/mysql` and
  `@relkit/mongodb` (`tests/conformance/replica-conformance.ts`), run with `RELKIT_TEST_DOCKER=1` on
  Bun 1.3.10, Node 22 and Node 24, and `tests/integration/database-replicas.test.ts` through a built
  server over HTTP. CI does not run them yet: no job starts a replica pair.

Decided by the lead under the owner's delegation, 2026-12-07 (phase 9, views):

- `defineView(name, fields, { query, view, reads })` maps to MikroORM's own kinds: no `view` is a
  virtual entity (`virtual: true` with the query as its `expression`), `view: true` a database view and
  `view: { materialized: true }` a Postgres materialized view, which MikroORM's schema generator and
  migrations create from the query. A virtual entity needs no primary key; a database view does,
  because MikroORM identifies its rows by one.
- The query is a `sql` statement without bound values, or SQL text: a stored view cannot hold
  parameters.
- A view's repository has `findOne`, `findOneOrFail`, `findMany` and `count`, and a materialized view
  `refresh`, which runs `refresh materialized view` through the session's write path.
- The graph's view-to-entity edges are the `view.reads` of the view's node in the service's
  `entities` capability, the entity names of its `reads`; `defineDatabase` fails when a view reads an
  entity the same service does not register.
- The Tier 1 proof is `integrations/packages/postgres/tests/conformance/labs-conformance.ts` (all three
  kinds through a generated migration) on Bun, Node 22 and Node 24, and the SQLite tests.

Decided by the lead under the owner's delegation, 2026-12-07 (phase 9, hooks and audit):

- Hooks are RelKit's, not MikroORM's: RelKit's `update`, `delete` and bulk writes are single
  statements that MikroORM's entity events never see. The hooks are `before`/`after` of `insert`,
  `update`, `upsert` and `delete`; they observe and may throw, and do not change the data.
- An entity with hooks or `audit: true` runs each key write in a `transaction` of the session, so the
  write, its hooks and its audit record share one savepoint (one transaction outside an invocation),
  and a throwing hook or a failed audit insert undoes all of it. A hook failure is
  `RELKIT_DB_HOOK_FAILED`; the write's span gets `relkit.database.hook` = `<Entity>.<hook>`.
- "Counted per entity and hook name" is one `relkit.database.hook` span per run, with
  `relkit.database.entity` and `relkit.database.hook`.
- The audit trail is a RelKit entity, `AuditRecord` on the table `audit_records` (not under the
  `relkit_` prefix, which migrations skip), added to a service's schemas when one of its entities has
  `audit: true`, so migrations create it. A record holds the actor, the entity, the action, the field
  names, the function and invocation ids and the time. It holds no value, and not the row's key
  either, since a key is a value.
- The actor is the signed-in user's id (`user.id` of the request's auth session) that the generated
  server passes with the invocation's routing; outside a request it is null.
- The Tier 1 proof is the Postgres `labs-conformance.ts` (migration, failing hook, audit records) on
  Bun, Node 22 and Node 24, and the SQLite tests with spans.

Decided by the lead under the owner's delegation, 2026-12-07 (phase 9, the move to Core, task 9.5):

- Nothing is promoted. Filters, read replicas, views, and hooks with the audit trail stay Labs rows of
  the maturity table with no package of their own, off the Core coverage table and the Core 1.0 surface.
- The Labs sources inside Core packages are listed per feature in `LABS_SOURCES_BY_FEATURE`
  (`scripts/maturity-features.ts`), which replaces the flat `LABS_SOURCES_IN_CORE`: a file is exempt from
  the Core `@experimental` check only while one of its features is Labs. Moving a row to Core therefore
  fails `bun scripts/maturity.ts` until its tags and its docs badge go, and fails
  `bun scripts/maturity-coverage.ts` until it has Tier 1 tests that a nightly workflow runs on Bun,
  Node 22 and Node 24, so the move is one change. `tests/unit/maturity-database-labs.test.ts` proves both
  for each of the four rows. A file shared by two Labs features (`define-entity.types.ts`) stays exempt
  until both move.
- Before a move, the Labs conformance scripts (`packages/relkit/tests/database/conformance/`, and
  `labs-conformance.ts` and `replica-conformance.ts` of the Postgres, MySQL and MongoDB packages) need a
  nightly job; today they run locally only.

## Edits made to the Docker change

So that `docker-only-deploy-and-local-defaults` and this change agree:

- `proposal.md`: a paragraph that names this change as the one that follows it.
- `design.md` section 2: `sqlite()` is exported from `relkit/database`. The Docker change has since dropped
  `mysql()`; this change adds it in `@relkit/mysql`.
- `design.md` section 3 and `tasks.md` 2.6: the Drizzle side stays small, because this change replaces it; the
  contract (the service opens from its entry, `connection` picks one) is what this change keeps.
- `design.md` section 8: a row for `@relkit/drizzle`.
- `design.md` R1: the command becomes `relkit db migrate up` with this change.

After the second review:

- `@relkit/effect-mq` and `effectMq()` are removed there (its task 6.13), with the spec deltas that this
  change had deferred.
- The Postgres service of its `compose.yaml` is the pgvector image.
- Its image starts with the start entry `server/start.js`, which this change extends.
- `RELKIT_POSTGRES_URL` is removed, and two database services on one database stop the start with
  `RELKIT_DATABASE_SHARED`.

## Sources

MikroORM facts come from these pages, read on 2026-12-04:

- [MikroORM 7 release notes](https://mikro-orm.io/blog/mikro-orm-7-released): zero-dependency core, Kysely as
  query runner
- [Upgrading from v6 to v7](https://mikro-orm.io/docs/upgrading-v6-to-v7): Node 22.17 requirement
- [Migrations](https://mikro-orm.io/docs/migrations): snapshot diff, initial migration, MongoDB and MySQL
  limits
- [Logging](https://mikro-orm.io/docs/logging): `loggerFactory`, `logQuery` fields, slow-query threshold
- [Events and lifecycle hooks](https://mikro-orm.io/docs/events): entity, flush and transaction events
- [Read connections](https://mikro-orm.io/docs/read-connections): replica routing rules
- [Raw queries](https://mikro-orm.io/docs/raw-queries): `execute`, `raw`, `sql`
- [Virtual entities](https://mikro-orm.io/docs/virtual-entities): read-only entities backed by a query
- [Usage with SQLite](https://mikro-orm.io/docs/usage-with-sqlite): `better-sqlite3`, and `bun:sqlite` through
  a Kysely dialect
- [better-auth-mikro-orm](https://npmjs.com/package/better-auth-mikro-orm): the community Better Auth adapter
- [Better Auth CLI](https://www.better-auth.com/docs/concepts/cli): `generate` and `migrate`, and which
  adapters each supports
- [Better Auth organization plugin](https://www.better-auth.com/docs/plugins/organization): the tables and
  fields used in the example
- [Better Auth database concepts](https://better-auth.com/docs/concepts/database): field options and how
  `defaultValue` is applied
- [pgvector](https://github.com/pgvector/pgvector): index types, dimension limits, filtering and iterative
  scans, concurrent index builds
- [pgvector for Node](https://npmjs.com/package/pgvector): the MikroORM types and distance functions
- [MongoDB: how to index fields for vector search](https://www.mongodb.com/docs/vector-search/indexes/vector-search-type.md):
  filter fields, dimension limit, eventual consistency
- [MongoDB Search and Vector Search for Community Edition](https://www.mongodb.com/products/updates/now-ga-mongodb-search-and-vector-search-for-community-edition/):
  general availability on self-managed deployments
- [MongoDB self-managed search](https://www.mongodb.com/docs/search/self-managed/current/): the `mongot`
  process and the `atlas-local` image

RelKit facts come from the repository at version 0.12.2: `packages/drizzle`, `packages/better-auth`,
`packages/cli/src/commands/db.ts`, `integrations/packages/postgres/src/drizzle/outbox.ts`,
`integrations/packages/postgres/src/schema.ts`, and the observability, maturity and versioning docs.
