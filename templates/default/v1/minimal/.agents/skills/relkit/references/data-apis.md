# Database, authentication, cache, and storage

For the full `defineApp` entries, `defineEnv`, `connection` selection, and environment variable workflow, read [Application configuration and environments](config-environments.md).

The database and auth integrations are specialized services, separate from `defineService` domain maps. `relkit add database` creates the Drizzle baseline in `src/services/database`; `relkit add auth` creates `src/services/auth` and its recognized `ALL` handler route. There should be one of each. Extend an existing one while preserving schema exports, environment fields, and routes.

## `defineEnv` and `defineDrizzleService`

```ts
import { defineEnv, env as envFactory } from "relkit/config";

export default defineEnv({
  DATABASE_PATH: envFactory.string().default(".relkit/app.sqlite"),
  BETTER_AUTH_SECRET: envFactory.secret(),
});
```

A database service opens from a `database` entry of `relkit.config.ts` and RelKit closes it at shutdown:

```ts
// relkit.config.ts
import { sqlite } from "relkit/database";
// …
database: { default: sqlite() }, // DATABASE_PATH; postgres() from @relkit/postgres reads DATABASE_URL
```

```ts
// src/services/database/service.ts
import { defineDrizzleService } from "@relkit/drizzle";
import * as schema from "./schema/index.js";

export default defineDrizzleService({ schema });
```

The service uses the entry `default`, or the only `database` entry; name another with `connection: "analytics"`. Two database services may not share one database: startup stops with `RELKIT_DATABASE_SHARED`. A Postgres entry also runs jobs, schedules and durable events, and one database service may share it with them. Without an entry and without `client`, `relkit check` fails with `RELKIT_APP_STORE_REQUIRED`.

`client` remains an option and wins when given; `relkit add database` currently writes that form:

```ts
import { defineDrizzleService } from "@relkit/drizzle";
import { openSqliteDatabase } from "@relkit/drizzle/sqlite";
import * as schema from "./schema/index.js";

export default defineDrizzleService({
  schema,
  client: ({ env }) => openSqliteDatabase(env.DATABASE_PATH),
  dispose: (database) => database.$client.close(),
});
```

Open the connection in the `client({ env })` factory and close it with `dispose` when needed. The factory may return a promise: `openSqliteDatabase` is async, and RelKit awaits it. Discovery does not run the factory. MySQL has no `database` entry yet, so a MySQL service passes `client`. Generate and review migrations with the installed Drizzle tooling; service creation does not create tables or apply migrations. After `npm run check` (or `bun run check`), generated context declarations provide typed `context.database`.

Open the database with the runtime-selecting client of its dialect, so the service runs on Node and on Bun. Do not import `bun:sqlite`, `node:sqlite` or `drizzle-orm/bun-*` in a service.

| Dialect    | Client                                             | Driver                                                         | Close                      |
| ---------- | -------------------------------------------------- | -------------------------------------------------------------- | -------------------------- |
| SQLite     | `openSqliteDatabase` from `@relkit/drizzle/sqlite` | `bun:sqlite` on Bun, `node:sqlite` on Node; nothing to install | `database.$client.close()` |
| PostgreSQL | `openPostgresDatabase` from `@relkit/drizzle/pg`   | Bun's built-in SQL on Bun, `pg` on Node                        | `database.$client.end()`   |
| MySQL      | `openMysqlDatabase` from `@relkit/drizzle/mysql`   | `mysql2`                                                       | `database.$client.end()`   |

A PostgreSQL or MySQL service with `client` passes the connection URL from `env.DATABASE_URL` to it. A Node application installs `pg` or `mysql2` itself; `relkit add database` adds it.

For a model callback that uses the native database, import `defineModel` from the selected dialect leaf: `@relkit/drizzle/sqlite`, `/pg` or `/mysql`. This keeps other drivers outside the declaration closure. A MySQL project installs `mysql2`, which is both the driver of `openMysqlDatabase` and the source of the upstream native database declarations.

## Version and apply migration source

New grouped scaffolds configure `src/services/database/migrations` beside the database service and schema. Keep SQL and required Drizzle metadata in Git, outside ignored `.relkit/`. One shared database has one ordered history, including authentication tables; do not create separate histories for business services. Existing flat apps retain their selected database service directory.

Set the required environment in the application root's `.env`, `.env.local` or shell; for a Postgres database in development, `bun run relkit docker`, then `docker compose up -d`, starts Postgres and writes `DATABASE_URL` to `.env.local`. Then run:

```sh
npm run db:generate
# Review the generated SQL and metadata before applying them.
npm run db:migrate
```

With Bun, run `bun run db:generate` and `bun run db:migrate`.

`db:generate` runs `drizzle-kit generate`. `db:migrate` invokes installed RelKit tooling, `relkit db migrate`, without copying a runner into the app. Root `drizzle.config.ts` explicitly owns dialect, schema, migration output, connection and supported log options. To select another config, run `npx relkit db migrate --config configs/database.ts` (`bun run relkit db migrate --config configs/database.ts` with Bun); relative output/database paths still use the application root. Keep delegated PostgreSQL/MySQL config deterministic because Kit loads it again. Existing shell variables take precedence over the environment files, which `relkit` commands read on Node and on Bun and `drizzle-kit` reads through the generated config; `.env.example` is documentation only.

Migration applies pending SQL only when explicitly invoked; scaffolding and service startup do not apply it, generate secrets or open the database. SQLite uses the native driver of the runtime that runs the command, `bun:sqlite` on Bun and `node:sqlite` on Node. PostgreSQL/MySQL run the app's installed Kit. Missing/empty/incompatible history requires generation or a compatible ORM/Kit pair, not a reset or fallback directory. Review failures before another manual run: SQL is not automatically retried, and dialect-specific partial DDL is not guaranteed to roll back. Keep the generated dependency patch and registration while required by the installed release: Bun reads it from `package.json`, pnpm from `pnpm-workspace.yaml`, and npm applies no patches (the repair changes only type declarations, so skipping it is safe).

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

Passing Better Auth options to `defineBetterAuthService` directly is deprecated; `relkit migrate` moves them into the Better Auth file. The root descriptor and session types remain available from `@relkit/better-auth`; native activation is owned by `@relkit/better-auth/drizzle` and selected by the server producer. RelKit adds the Drizzle database when the options set no `database`, so Better Auth needs its tables in that schema. RelKit mounts the handler at `basePath` (`/api/auth` by default); pass `mount: false` only to mount it yourself with a raw `ALL` route. Require a session on a route with `auth: "required"`. Supply a stable server-side `BETTER_AUTH_SECRET` and correct public `BETTER_AUTH_URL`; the scaffold only adds environment examples. Protect application routes and enforce ownership separately from signing in.

The selected auth scaffold installs Better Auth 1.7.7, whose generated `account` table has no `issuer` column, and keeps the existing migration contract. It emits an override to the official `@better-fetch/fetch` 1.3.2 typing fix for Bun/npm and pnpm, and installs `@cloudflare/workers-types` 4.20250121.0 as a development-only requirement of the upstream D1 declarations. Preserve these fields and the separate Drizzle patch when extending the project; none applies SQL.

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
