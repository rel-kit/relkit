# Database, authentication, cache, and storage

For the full `defineApp` entries, `defineEnv`, `connection` selection, and environment variable workflow, read [Application configuration and environments](config-environments.md).

The database and auth integrations are specialized services, separate from `defineService` domain maps. `relkit add database` creates the `relkit/database` service in `src/services/database`; `relkit add auth` creates `src/services/auth` and its recognized `ALL` handler route. There should be one of each. Extend an existing one while preserving its entities, environment fields, and routes. Database code imports `relkit/database`, and `@relkit/postgres` for a Postgres entry; RelKit carries MikroORM, so never install or import it.

## Entities and `defineDatabase`

A database service opens from a `database` entry of `relkit.config.ts`, and RelKit closes it at shutdown:

```ts
// relkit.config.ts
import { sqlite } from "relkit/database";
// …
database: { default: sqlite() }, // DATABASE_PATH; postgres() from @relkit/postgres reads DATABASE_URL, mysql() from @relkit/mysql MYSQL_URL, mongo() from @relkit/mongodb MONGO_URL
```

Each entity lives in its own file, `src/services/database/entities/<name>.entity.ts`, and exports the entity under the file's name in PascalCase:

```ts
// src/services/database/entities/order.entity.ts
import { defineEntity } from "relkit/database";

export const Order = defineEntity(
  "Order",
  (t) => ({
    id: t.id(),
    customerEmail: t.string().index(),
    status: t.enum(["open", "shipped"]).default("open"),
    totalCents: t.integer(),
    note: t.text().nullable(),
    archived: t.boolean().default(false),
    lines: () => t.hasMany(OrderLine, "order"),
    ...t.timestamps(),
  }),
  {
    extend: (repo) => ({
      // A new name adds a method.
      openFor: (customerEmail: string) =>
        repo.findMany({ where: { customerEmail, status: "open" } }),
      // A built-in name replaces that method, with the same arguments and result.
      findOne: async (args) => {
        const order = await repo.findOne(args);
        return order?.archived ? null : order;
      },
    }),
  },
);
```

Field builders include `id()` (or `id("uuid")`), `string()`, `text()`, `integer()`, `bigint()`, `float()`, `decimal()`, `boolean()`, `datetime()`, `date()`, `json()`, `uuid()`, `enum([...])` and `timestamps()`, with `.unique()`, `.index()`, `.primary()`, `.default(value)`, `.nullable()` and `.column(name)`. A relation is `() => t.belongsTo(Entity)` or `() => t.hasMany(Entity, "inverse")`; the `() =>` is required. Options are `table`, `columns` (`"snake_case"` by default, `"preserve"` for an existing table), `uniques`, `indexes` and `extend`.

`extend` is the one place to add or replace a method. `repo` is always the built-in repository, so a replacement calls `repo.findOne(args)` and an added method gets the built-ins, not replacements. An added method sees only its own repository; logic across entities belongs in a function. Inside a relation cycle, an entity's own `extend` cannot read its row fields: put such methods in the service-level `extend`.

```ts
// src/services/database/service.ts
import { defineDatabase } from "relkit/database";
import { Order } from "./entities/order.entity.js";
import { OrderLine } from "./entities/order-line.entity.js";
import { authEntities } from "./entities/auth.entities.js";

export default defineDatabase({
  entities: { ...authEntities, orders: Order, orderLines: OrderLine },
  extend: {
    authUsers: (repo) => ({ byEmail: (email: string) => repo.findOne({ where: { email } }) }),
  },
});
```

The key is the repository name on `context.database`. The service-level `extend` takes the same callbacks, keyed by repository name, and is how to add or replace methods on entities the app does not own, such as the generated auth entities. Options are `entities`, `connection` (a `database` entry name; else the entry `default`, else the only one), `default`, `id` and `extend`. Two database services may not share one database: startup stops with `RELKIT_DATABASE_SHARED`. A Postgres entry also runs jobs, schedules and durable events. Without an entry, `relkit check` fails with `RELKIT_APP_STORE_REQUIRED`. After `bun run check`, generated context declarations provide typed `context.database`.

## Query in a function

Each entity has a repository on `context.database` (and `context.databases.<name>` for services declared in `dependencies.databases`): `findOne({ where, populate })`, `findOneOrFail`, `findMany({ where, orderBy, limit, offset, populate })` (default limit 100), `count`, `insert({ data })`, `update({ where, data })`, `upsert({ where, create, update })`, `delete({ where })`, and the bulk `insertMany`, `updateMany` and `deleteMany`. `update`, `delete` and `upsert` need a primary or unique key in `where` (`RELKIT_DB_WRITE_KEY`, `RELKIT_DB_UPSERT_KEY`); change many rows with the bulk methods. The contents of `where`, `orderBy` and `populate` are MikroORM's own formats, such as `{ email: { $like: "%@acme.com" } }`. In a read filter a key whose value is `undefined` is dropped and `null` means `is null`; in a write filter `undefined` is an error (`RELKIT_DB_FILTER_UNDEFINED` on the bulk methods). Rows are plain results: assigning to one saves nothing. Bulk methods and raw SQL skip change tracking and entity hooks.

`Entity.schema` holds Standard Schema values for function `input` and `output`: `row`, `insert`, `update`, `id` and `page`, with `pick`, `omit`, `partial` and `extend` (and `with("relation")` on `row`). `insert` and `update` take an ISO 8601 string for a date and give the handler a `Date`. Import the entity file from routes and other services; it is public beside `service.ts`.

```ts
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { Order } from "@app/services/database/entities/order.entity.js";

export default defineFunction({
  input: z.object({
    status: z.enum(["open", "shipped"]).optional(),
    page: z.number().int().min(1).default(1),
  }),
  output: Order.schema.page,
  handler: ({ status, page }, { database }) =>
    database.orders.findMany({
      where: { status },
      orderBy: { createdAt: "desc" },
      page,
      perPage: 20,
    }),
});
// { rows, total, page, perPage, lastPage, nextPage }
```

With `page` (from 1) and `perPage` (default 20, at most 100), `findMany` returns a page with the total instead of rows. `page` with `limit` or `offset` is a type error. `Order.schema.page(Order.schema.row.pick("id", "status"))` is a page of another row shape.

On a `mysql()` entry (`@relkit/mysql`, `MYSQL_URL`; guide: https://relkit.dev/docs/modules/database/mysql) the methods are the same, but an `upsert` whose `create` sets another unique column fails with `RELKIT_DB_UPSERT_KEY`, and a failed migration keeps its earlier schema statements, because MySQL commits each one. Jobs and events need a `postgres()` entry.

On a `mongo()` entry (`@relkit/mongodb`, `MONGO_URL`, a replica set; guide: https://relkit.dev/docs/modules/database/mongodb) entities take the key `t.id("objectId")`, a 24-character hex string, and the methods are the same. MongoDB has no savepoints: a failed write such as a duplicate key fails the invocation with `RELKIT_DB_TRANSACTION_ABORTED` even when the handler catches it, so read the unique key first or set `transaction: "per-call"`. Migrations are written by hand (`relkit db migrate create` writes a blank one importing `Migration` from `@relkit/mongodb/migrations`); `database.query` fails with `RELKIT_DB_QUERY_DIALECT`; Better Auth, jobs and events need a SQL or `postgres()` entry.

Vector search runs on a `postgres()` entry (guide: https://relkit.dev/docs/modules/database/vector-search). Declare `embedding: t.vector(1536).nullable()` (`{ precision: "half" }` above 2,000 dimensions) and `indexes: [{ on: "embedding", type: "vector", distance: "cosine", filterBy: ["organizationId"] }]`, then `findNearest({ field: "embedding", to, where, limit })` returns rows nearest first, each with `distance` (lower is closer), and leaves out rows without a vector. On a `mongo()` entry the index becomes a search index created by `createSearchIndex` in a migration, `where` may use only `filterBy` fields, rows carry `score` (higher is closer) instead of `distance`, and new documents are searchable only after a delay. Compute embeddings in a job after the row is saved and write them with `update`; never call a model inside a write.

Raw SQL runs through `database.query`; each `${value}` is a bound parameter, and `raw(text)` inserts trusted text such as a table name:

```ts
import { sql } from "relkit/database";

const rows = await database.query<{ status: string; n: number }>(
  sql`select status, count(*) as n from orders where created_at >= ${since} group by status`,
);
```

## Transactions

Each invocation is one transaction per database it writes. The first write opens it; each write runs in its own savepoint, so a caught error undoes only that call. The transaction commits when the handler returns, and the response is sent after the commit. A throw, a returned declared error, a timeout or an abort rolls every write back; a function that must keep a row while returning an error sets `transaction: "per-call"`. `"per-call"` commits each write on its own and is the default for agent functions and streaming routes; use it for long work such as model or HTTP calls. A nested function call joins the caller's transaction in a savepoint: its failure undoes only its writes. `database.transaction(async (tx) => …)` still works in both modes. There is no transaction across two databases.

Events published and jobs triggered in the handler leave after the commit and are dropped on rollback; `trigger` returns the run id at once. On the same Postgres entry their rows are written in the transaction. Every other send is held in memory and is at most once: a crash between commit and send loses it.

## Migrations

New scaffolds keep migrations beside the service at `src/services/database/migrations`, with its `.snapshot.json`, in Git. One database service has one ordered history, auth tables included; do not split histories by business service. Set the environment in `.env`, `.env.local` or the shell (for Postgres in development, `bun run relkit docker`, then `docker compose up -d`, writes `DATABASE_URL` to `.env.local`). Then run:

```sh
bun run db:generate   # relkit db migrate create: writes one migration from the entity diff
# Review the generated migration before applying it.
bun run db:migrate    # relkit db migrate up
```

`relkit db migrate create [--name <name>] [--initial]`, `up [--to <name>]`, `down [--to <name>]` and `status [--check]` each take `--database <service>` when the app has several. `create --initial` adopts a database whose tables already exist. `status --check` fails with `RELKIT_DB_MIGRATION_PENDING` or `RELKIT_DB_SCHEMA_DRIFT`. Nothing applies migrations implicitly: `create`, `relkit add` and `relkit auth generate` only write files. A server with a pending migration does not report ready and names it with `RELKIT_DB_MIGRATION_PENDING`. A built server carries a migrate entry, `node server/migrate.js` (see [deployment](deployment.md)); `server/start.js` applies `sqlite()` migrations before it starts. Review failures before another run: SQL is not retried automatically.

## `defineBetterAuthService`

Configure plain Better Auth in `src/services/auth/better-auth.ts`, then serve that instance from `src/services/auth/service.ts`:

```ts
// src/services/auth/better-auth.ts
import { betterAuth } from "better-auth";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3000",
  emailAndPassword: { enabled: true },
});
```

```ts
// src/services/auth/service.ts
import { defineBetterAuthService } from "@relkit/better-auth";
import { auth } from "./better-auth.js";

export default defineBetterAuthService({ auth });
```

RelKit adds the default database service when the options set no `database`. Auth tables are entities generated from the Better Auth config into `src/services/database/entities/auth.entities.ts`, which exports `authEntities` for the service's `entities`. Never edit that file: change `better-auth.ts`, then run `bun run relkit auth generate`, which regenerates the entities and creates a migration. `bun run relkit add auth <plugin>` (such as `organization`) adds the plugin, regenerates and creates the migration; `bun run relkit remove auth <plugin>` reverses it, and its migration that drops tables is never applied automatically. `relkit check` and `relkit dev` fail with `RELKIT_AUTH_ENTITIES_STALE` when the config and the file differ; startup fails with `RELKIT_AUTH_SCHEMA_MISMATCH` when the database lacks a table or column. Application entities may relate to the generated ones, such as `() => t.belongsTo(AuthUser)`.

RelKit mounts the handler at `basePath` (`/api/auth` by default); pass `mount: false` only to mount it yourself with a raw `ALL` route. Require a session on a route with `auth: "required"`; `context.auth` follows the invocation's transaction. Supply a stable server-side `BETTER_AUTH_SECRET` and correct public `BETTER_AUTH_URL`; the scaffold only adds environment examples. Protect application routes and enforce ownership separately from signing in.

## `defineCache` and `defineBucket`

```ts
import { defineCache } from "relkit/cache";
import { z } from "zod";

export default defineCache({
  id: "orders.prices",
  key: z.object({ sku: z.string() }),
  value: z.number().int().nonnegative(),
  defaultTtlMs: 60_000,
  maxTtlMs: 300_000,
});
```

```ts
import { defineBucket } from "relkit/buckets";

export default defineBucket({
  id: "assets.objects",
  visibility: "private",
  maxObjectBytes: 5_000_000,
  allowedContentTypes: ["application/json", "image/*"],
});
```

A cache uses a `cache` entry (`cache: { default: redis() }` from `@relkit/redis`, reading `REDIS_URL`) and a bucket a `storage` entry (`storage: { default: s3() }` from `@relkit/s3`, reading `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`). Each uses the entry `default`, or the only one of its kind; name another with `connection`, such as `connection: "receipts"` for `storage: { default: s3(), receipts: s3() }`, which reads `RECEIPTS_S3_*`, else `S3_*`. `relkit add cache` and `relkit add bucket` scaffold the descriptor and add the entry. Declare each resource in a function's `dependencies` before using its checked context client. An entry does not create Redis, S3, or credentials: for development, run `npx relkit docker` (`bun run relkit docker` with Bun), then `docker compose up -d`, which starts Redis or MinIO and writes their values to `.env.local`; in production the host sets the variables.
