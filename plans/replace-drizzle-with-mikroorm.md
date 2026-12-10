# Plan: replace @relkit/drizzle with MikroORM

Dec 4, 2026 · @Mustafa Elsayed

## Summary

Replace `@relkit/drizzle` with a built-in `relkit/database` module backed by MikroORM 7, before RelKit 1.0. Drizzle is Core today, so after 1.0 this change would need a major release.

- **What changes:** tables become entities, the query code behind RelKit's model layer is replaced by MikroORM repositories, and `defineModel` folds into `defineEntity`.
- **What stays:** the call style (`database.users.findOne(...)`), the method names and their arguments, the default page limit, the service boundary, lazy connections, the `relkit.database.*` trace names, redaction rules, and the Better Auth mount.
- **What is new:** relations, real query operators, generated migrations, MongoDB, read replicas, views, events held until commit, and auth entities generated from the Better Auth config.
- **Gate:** a two-day port of `examples/data-model` decides go or no-go (see Costs and risks).

The RelKit-side API in this plan is proposed. Claims about MikroORM, pgvector, MongoDB and Better Auth come from running their packages or from their documentation on 4 December 2026. The Evidence section lists each check and what is still untested.

## Why change

RelKit currently maintains its own query layer on top of Drizzle, and that layer is the weakest part of the database story. Moving to MikroORM lets RelKit keep the same calls, replace the code behind them, and inherit features it would otherwise have to build.

| Today with `@relkit/drizzle` | With MikroORM |
| --- | --- |
| `Where<T>` is `Partial<Row<T>>`: equality only, no `<`, `in`, `or` | Full operators (`$gte`, `$in`, `$or`) and filters on related entities |
| No relations in the model API; joins need a custom `defineModel` extension | `belongsTo` / `hasMany` on the entity, loaded with `populate` |
| `upsert` is select-then-write and documented as not atomic | Native upsert |
| One row per call; bulk work is a loop | insertMany, updateMany and deleteMany each run as one statement |
| Migrations come from a separate `drizzle.config.ts` and drizzle-kit | Migrations generated from an entity diff, per database |
| `transaction.ts` hand-manages `begin`/`commit` and a SQLite lock | Transactions owned by the ORM, one per invocation |
| Three dialect entry points (`/sqlite`, `/pg`, `/mysql`) with their own client code | One `driver` setting; MikroORM owns the clients |
| Several SQL databases already work through dependencies.databases; the default needs `default: true` on one service | The same shape, plus MongoDB and migrations per database |
| No replicas, views, or lifecycle hooks | Read replicas, virtual and view entities, entity and transaction events |

**Benefits for RelKit itself**

- **Less code to own.** `packages/drizzle` source is about 3,000 lines, most of it the operations, model, lease and transaction code that MikroORM replaces.
- **Same style.** MikroORM's `defineEntity` reads like `defineFunction` and `defineCache`, so entities fit the descriptor model and the app graph.
- **Fits the zero-dependency goal.** `@mikro-orm/core` has no runtime dependencies in v7. `@relkit/drizzle` depends on `effect` and `zod` directly.
- **One source of truth for shapes.** Insert and row schemas derive from the entity, replacing `context.database.zodSchemas`.

**Benefits for application developers**

- Entities, relations and migrations from one definition, imported only from `relkit/database`.
- Queries that cover real cases without dropping to custom extensions.
- Database behaviour declared on the function (`databaseAccess: "read"`), which RelKit can check.

## Costs and risks

The change is breaking for every app with a database, and four unknowns can stop it. A short spike settles them before any package work starts.

| Risk | Why it matters | How the spike answers it |
| --- | --- | --- |
| Better Auth | `@relkit/better-auth` imports `@relkit/drizzle/server` internals. The MikroORM adapters for Better Auth are small community packages, and one states it cannot manage the schema | Generate entities for the core tables and the organization plugin, then run sign-up, sign-in and session against them with a RelKit-owned adapter built on Better Auth's `createAdapter` |
| Node floor | MikroORM 7 needs Node 22.17+; RelKit declares 22.13+ | Decide whether to raise `engines.node`; run the Node 22 and 24 suites |
| Dev loop | Entity discovery adds work to each reload; the budget is 1 s at p95 for 100 functions | Add 30 entities to the benchmark app and compare reload p95 |
| Cloudflare Workers | Workers is a Labs runtime; MikroORM lists Workers support but RelKit has not run it there | Boot the ported example on Workers with the Postgres driver |

**Costs that are certain**

- **A breaking release.** Per the versioning policy it needs a `relkit migrate` rule, a migration guide, and one minor release where `@relkit/drizzle` still works with a `RELKIT_DEPRECATED_*` warning.
- **Not zero dependencies yet.** MikroORM core has none, but each driver brings Kysely and a database client.
- **Two vocabularies.** RelKit keeps findMany and insert where MikroORM says find and create. RelKit's docs must list the methods, and say that the filter and option formats inside them are MikroORM's.
- **Version coupling.** MikroORM's types become part of `relkit/database`, so a MikroORM major release is a RelKit major release.
- **Scope of the edit.** About 500 files mention Drizzle outside archived specs, roughly 120 of them docs pages: the package itself, Better Auth, testing, CLI scaffolding and `relkit db`, three examples, templates' agent skills, and the docs.

**Go / no-go:** proceed if Better Auth passes and the reload budget holds. If Better Auth fails, keep Drizzle and expose it directly instead of through the model layer. A Workers failure alone does not block, because Workers is Labs.

## Target design

Everything is imported from `relkit/database`; no application file names MikroORM or a driver package. RelKit owns the connection lifecycle and the per-invocation session, and passes queries straight through to MikroORM.

**Module layout**

| Path | Contents |
| --- | --- |
| `relkit/database` | `defineEntity`, `defineView`, `defineDatabase`, `sql`, `raw`, and the types `Database`, `Row`, `Insert` |
| `relkit/database/advanced` | The rest of MikroORM's API, re-exported and marked Labs |
| Driver packages | Optional peers installed by `relkit add database --driver postgres`; never imported by app code |

**Entities**

An entity holds its fields, its relations, and any extra query methods. There is no separate `defineModel`.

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
    byEmailDomain: (domain: string) =>
      repo.findMany({ where: { email: { $like: `%@${domain}` } } }),
    deactivate: (id: number) =>
      repo.update({ where: { id }, data: { active: false } }),
  }),
  override: {
    findOne: async ({ args, base }) => {
      const user = await base(args);
      return user?.active === false ? null : user;
    },
  },
});

export const Membership = defineEntity("Membership", (t) => ({
  id: t.id(),
  organizationId: t.string().index(),
  role: t.enum(["member", "admin"]).default("member"),
  user: () => t.belongsTo(User),
  ...t.timestamps(),
}));
```

Three rules come from type-checking this shape:

- Relations need the `() =>` in front. Without it, two entities that reference each other fail to type-check.
- `extend` must be a callback that receives the typed repository. In today's object form, `({ repo }, domain) => ...`, TypeScript cannot infer `repo` and it becomes untyped.
- An extra method sees its own repository only. Logic that spans entities belongs in a function.

**Database service**

Entities are registered by name, like `schema` today. The key becomes the property on `database`.

```ts
// src/services/database/service.ts
import { defineDatabase } from "relkit/database";

export default defineDatabase({
  driver: "postgres",              // "sqlite" | "postgres" | "mysql" | "mongo"
  entities: { users: User, memberships: Membership },
  connection: ({ env }) => ({ url: env.DATABASE_URL }),
  default: true,
});
```

The service also accepts `extend`, with the same callback form, for entities the application does not own, such as the generated auth entities.

**Queries in a function**

The existing names stay: `context.database` for the default service and `context.databases.<name>` for declared ones, with one repository per entity.

```ts
defineFunction({
  databaseAccess: "write",                               // or "read" for replicas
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
| `insert({ data })` | The inserted row with its id | Create and write immediately |
| `update({ where, data })` | The updated row or `null` | Load, assign, write |
| `upsert({ where, create, update })` | The row | MikroORM's native upsert, which is atomic |
| `delete({ where })` | The deleted row or `null` | Load and remove |
| `transaction(async (tx) => ...)` | The callback's result | An inner transaction with the same repositories on `tx` |

New methods on every repository: `count`, `findOneOrFail`, `insertMany`, `updateMany`, `deleteMany`.

RelKit owns the method names. The contents of `where`, `orderBy` and `populate` are MikroORM's own formats, passed through unchanged, so its documentation applies to them.

For raw SQL, the query builder, or anything else, `database.em` is the MikroORM session:

```ts
const rows = await database.em.execute(
  "select status, count(*) as n from orders where created_at >= :since group by status",
  { since },
);
```

**Lifecycle rules**

1. The connection is opened lazily on first use, as today, and closed after admitted work drains.
2. Each invocation gets its own session per declared database, and the repositories are bound to it.
3. A write method runs immediately. The first write opens a transaction on that database.
4. When the handler returns a value, each open transaction commits.
5. When the handler throws or returns a declared error, each open transaction rolls back.
6. Rows returned by queries are results, not live objects: assigning to one does not save. Changes go through `update`. Code that uses `database.em` directly follows MikroORM's rules and flushes itself.
7. A `"read"` function uses replicas and rejects write methods.
8. There is no transaction across two databases. A function that writes to two is flagged with a diagnostic naming the risk.

**Application config**

```ts
// relkit.config.ts
databases: {
  main: postgres({
    url: binding.secret("MAIN_DATABASE_URL"),
    replicas: [binding.secret("MAIN_REPLICA_URL")],
  }),
  documents: mongo({ url: binding.secret("MONGO_URL") }),
},
```

Connection values move from the service's `client` callback into named bindings, like caches and buckets. That keeps secrets out of the graph and lets tests swap a profile.

## API replacement map

Query call sites keep working: the methods keep their names and arguments. What changes is how tables, extensions and the service are declared. `database` below is `context.database`.

**Authoring**

| Current | Replacement | Notes |
| --- | --- | --- |
| `sqliteTable` / `pgTable` / `mysqlTable` from `drizzle-orm` | `defineEntity(name, (t) => ({...}))` | One syntax for every driver |
| `defineDrizzleService({ schema, client, dispose })` | `defineDatabase({ driver, entities, connection })` | The `schema` map becomes the `entities` map with the same keys; `client` and `dispose` go away |
| `@relkit/drizzle/sqlite`, `/pg`, `/mysql`, `openSqliteDatabase` | `driver: "sqlite"` and so on | Three entry points become one option |
| `default: true`, `id` | Unchanged |  |
| `dependencies: { databases: { main, analytics } }` | Unchanged |  |
| `defineModel({ table, extend })` and `models: { users }` on the service | `extend` in the third argument of `defineEntity` | A callback that receives the repository |
| `overrides: { users: { findOne } }` on the service | `override` in `defineEntity` | Same `{ args, base }` shape |
| `context.database.zodSchemas.users.insert` | Kept; also available as `User.insert` and `User.row` | Standard Schema, usable as function `input` and `output` |

**Queries**

| Method | Call site | What improves |
| --- | --- | --- |
| `findOne({ where })` | Unchanged | `where` takes operators and related fields; `populate` loads relations |
| `findMany({ where, orderBy, limit, offset })` | Unchanged; default limit stays 100 | The same, plus ordering by several fields |
| `insert({ data })` | Unchanged | Can insert related rows in one call |
| `update({ where, data })` | Unchanged |  |
| `upsert({ where, create, update })` | Unchanged | Atomic; today it is select-then-write |
| `delete({ where })` | Unchanged |  |
| `transaction(async (tx) => ...)` | Unchanged | Optional in most functions, see below |

One behaviour changes: writes in one invocation now commit together when the handler returns. Today each call outside an explicit `transaction` commits on its own.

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

**Overrides keep their shape and move with them**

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

// after: on the entity, same body
defineEntity("User", (t) => ({ /* fields */ }), {
  override: {
    findOne: async ({ args, base }) => {
      const user = await base(args);
      return user?.active === false ? null : user;
    },
  },
});
```

An override changes one method. This one hides inactive users from `findOne`, but `findMany` and relation loading still return them. For rules about which rows are visible, a filter on the entity covers every query:

```ts
defineEntity("User", (t) => ({ /* fields */ }), {
  filters: { active: { where: { active: true }, default: true } },
});
```

Use overrides for method behaviour, such as extra checks, and filters for data visibility.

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

This handler runs after the migration with one possible edit: where a foreign-key column became a relation, the key is the relation name, here user instead of userId. It can also be shortened, because the input schema comes from the entity and the invocation is already one transaction:

```ts
// after, simplified
input: User.insert.pick("email").extend({ organizationId: z.string().min(1) }),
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
| `@relkit/postgres` `outbox(tx).publish(event, payload)` on a Drizzle transaction | `outbox(database)`; it only needs `execute`, which the session has |
| `@relkit/testing` `activateDrizzleTestServices` | Same entry point on the new service; tables created from entities in in-memory SQLite |
| Raw Drizzle `sql` in app code | `sql` and `raw` from `relkit/database`, or `database.em.execute(sql, params)` |

## Authentication with Better Auth

Auth tables are generated from the Better Auth config, so a developer never looks up which tables or fields a plugin needs. The config is the only source of truth; the CLI turns it into entities and a migration in one step.

Better Auth's own CLI builds Drizzle schemas by reading `getAuthTables` from `better-auth/db`. RelKit calls the same function and writes `defineEntity` files instead.

This was run. `getAuthTables` on better-auth 1.7.29, with `organization()` enabled and two custom user fields, returned seven tables. For every field it gave the type, whether it is optional, unique or indexed, its foreign key with the delete rule, and its default. That is everything the generator needs.

**One command per change**

```sh
relkit add auth organization
```

```text
✓ Added organization() to src/services/auth/better-auth.ts
✓ Regenerated src/services/auth/entities/auth.entities.ts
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

**What is generated**

```ts
// src/services/auth/entities/auth.entities.ts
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

The file also exports `authEntities`, a map keyed by name, which the database service registers with `entities: { ...authEntities, profiles: Profile }`. Queries then read `database.authUsers.findOne(...)`. To add query methods to a generated entity, use the service-level `extend`, because the file itself is regenerated.

**Fixed mapping rules**

Each Better Auth field attribute maps to exactly one piece of entity code, so the output is the same on every machine.

| Better Auth field | Generated entity code | Seen in the run |
| --- | --- | --- |
| `type: "string"` | `t.string()` | `organization.name` |
| `type: "number"` | `t.integer()` |  |
| `type: "boolean"` | `t.boolean()` | `user.emailVerified` |
| `type: "date"` | `t.datetime()` | `session.expiresAt` |
| `type: ["user", "admin"]` | `t.enum(["user", "admin"])` | The custom `user.role` field |
| `required: false` | `.optional()` | `organization.logo` |
| `unique: true` | `.unique()` | `organization.slug`, `session.token` |
| `index: true` | `.index()` | `member.organizationId`, `invitation.email` |
| `references: { model, field }` | `() => t.belongsTo(Model, { column })`, plus `hasMany` on the other side | `member.userId` to `user.id` |
| `references.onDelete: "cascade"` | `{ onDelete: "cascade" }` on the relation | `session.userId`, `account.userId` |
| `fieldName`, `modelName` | Pinned column and table names |  |
| `defaultValue` | Not written as a database default; Better Auth fills the value when it writes | `member.role` is `"member"`, `invitation.status` is `"pending"` |
| No `id` in the field list | `id: t.string().primary()` added to every entity | All seven tables |

Better Auth's database documentation confirms the default rule: a `defaultValue` "only applies in the JavaScript layer; in the database, the field will be optional".

**Guards when someone skips the CLI**

1. `relkit check` and `relkit dev` compare the config's tables with the hash in the generated file's header, and fail with the fix:

   ```text
   RELKIT_AUTH_ENTITIES_STALE
     better-auth.ts enables "organization", but auth.entities.ts was generated without it.
     Missing: AuthOrganization, AuthMember, AuthInvitation; AuthSession.activeOrganizationId
     Run: relkit auth generate
   ```
2. `relkit db migrate status` shows the pending migration, and `relkit start` does not report ready while one is pending.
3. Startup keeps today's `RELKIT_AUTH_SCHEMA_MISMATCH`, which names any table or column the database still lacks. Better Auth does not validate custom adapters unless they register a check, so RelKit's adapter must register one.

**Custom fields**

Customization goes in the Better Auth config, never in the generated file:

```ts
// better-auth.ts
user: { additionalFields: { locale: { type: "string", required: false } } },
```

`relkit auth generate` then adds `locale: t.string().optional()` to `AuthUser` and creates the migration.

**Relations from application entities**

The generated file exports ordinary entities, so application data can relate to them with full types. Today the auth tables are separate, with only a plain `userId` text column.

```ts
export const Project = defineEntity("Project", (t) => ({
  id: t.id(),
  name: t.string(),
  organization: () => t.belongsTo(AuthOrganization),
}));
```

**The adapter**

RelKit owns the Better Auth adapter. It implements Better Auth's adapter methods (`create`, `findOne`, `findMany`, `update`, `delete`, `count`) on the invocation's session, and `createSchema` so that `npx auth generate` also produces entity files. Auth queries then appear in the same trace as the function, under the existing `auth.*` labels.

**What does not change**

- `better-auth.ts` itself, `defineBetterAuthService({ auth })`, and the `/api/auth` mount.
- `context.auth.getSession()` in functions, and `auth: "required"` on routes.

## Vector search

A vector is a field type with its own index and one search method, with the same RelKit API on Postgres and MongoDB, shipped as Labs in phase 7. The Postgres path was run; the MongoDB path was checked against package typings and MongoDB's documentation but not run. The Evidence section lists each check.

**API**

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

**What this produces on Postgres**

MikroORM 7.2.13 with pgvector's `VectorType` generated the following from a `defineEntity`, and the statements ran on PostgreSQL 19 with pgvector 0.8.7:

```sql
create table "document" ("id" serial primary key, "content" text not null,
  "organization_id" varchar(255) not null, "embedding" vector(1536) null);
create index "document_embedding_idx" on "document" using hnsw ("embedding" vector_cosine_ops);

select "d".* from "document" as "d" where "d"."organization_id" = 'acme'
  order by "embedding" <=> '[1,2,3]' asc limit 5;
```

**How the two databases differ**

|  | Postgres | MongoDB |
| --- | --- | --- |
| Storage | `vector(N)` column from the pgvector extension | An array of numbers in the document |
| Type in MikroORM | None built in; pgvector's `VectorType` from `pgvector/mikro-orm` | A plain array |
| Index | HNSW or IVFFlat, a normal table index | A `vectorSearch` search index, created with the driver's `createSearchIndex` |
| Query | `order by embedding <=> $1` | A `$vectorSearch` stage, sent through MikroORM's `aggregate` |
| Largest indexable vector | 2,000 dimensions; 4,000 as `halfvec` | 8,192 dimensions |
| Filtering | Applied after the index scan, so results can come back short | Only on fields declared in the index as `filter` |
| Freshness | Index updates with the write | Eventually consistent |
| Result value | Distance, lower is closer | Score |
| Availability | Postgres 13+ with pgvector installed | Atlas, or self-managed 8.2+ with the `mongot` search process |

**What RelKit has to handle on Postgres**

Items 1 to 4 were observed in the test run. Item 5 is from pgvector's documentation.

1. **Rows without an embedding are returned.** A row whose embedding was null came back after the real matches. `findNearest` adds `embedding is not null`.
2. **Filtered searches can come back empty.** With 5,000 rows, 50 matching the filter and a limit of 10, the default query returned 0 rows. With `hnsw.iterative_scan = strict_order` it returned 10. `findNearest` sets iterative scan whenever `where` is present.
3. **Large embeddings need `halfvec`.** An HNSW index on `vector(3072)` failed with "column cannot have more than 2000 dimensions for hnsw index". The same index on `halfvec(3072)` was created. `relkit check` fails when an indexed `t.vector(n)` has more than 2,000 dimensions and is not declared as half precision.
4. **The extension is not created for you.** MikroORM's schema output had no `create extension` statement. The migration generator adds `create extension if not exists vector` first.
5. **Index builds should not block writes.** pgvector's documentation says to create indexes concurrently in production. That needs a non-transactional migration, which the generator emits for vector indexes.

**What RelKit has to handle on MongoDB**

These come from the installed packages' typings and MongoDB's documentation.

1. **Filter fields must be declared.** MongoDB requires each filtered field to be indexed with the `filter` type. `filterBy` declares them, and `relkit check` fails when `findNearest` filters on an undeclared field.
2. **New rows are not searchable at once.** MongoDB states that the latest data might not be available immediately and that its vector indexes are eventually consistent. This is documented for users, and tests poll `listSearchIndexes` until the index reports `queryable`, as MongoDB's own example does.
3. **MikroORM has no search-index helper.** Its MongoDB driver exposes `aggregate` and `getCollection`, but nothing for search indexes, and it generates only blank migrations for MongoDB. RelKit writes the `createSearchIndex` call, with `type: "vectorSearch"`, into the migration.
4. **A separate process is required when self-managed.** Vector search runs in `mongot`. RelKit's Docker recipe for local development uses MongoDB's `atlas-local` image, which MongoDB says is for evaluation only.

**Embeddings and agents**

- RelKit does not call an embedding model inside a write. A task computes the embedding after the row is saved and writes it with `update`.
- A function that calls `findNearest` becomes an agent tool through the existing `asTool`.
- `findNearest` gets its own span label. The vector is never recorded; dimensions, limit and distance metric are.

**Not yet tested**

- MikroORM connected to a live Postgres for these queries. The SQL it generated was run directly.
- Anything on a live MongoDB.
- One result field for both databases. Postgres returns a distance and MongoDB a score, and the conversion between them was not confirmed.

## Observability and analytics

Database telemetry plugs into the pipeline RelKit already has; no new exporter, store or handler API is needed. Today the Drizzle package emits `relkit.database.*` spans through `observeExecution` and `frameworkTrace`, and the Inspector labels them "database call". The plan keeps those names and adds statement-level and change-level detail from two MikroORM hooks.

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
| SQL statement | MikroORM `loggerFactory`; `logQuery` receives `query`, `took`, `label`, `connection` | An event on the active database span: statement text, duration, read or write connection | Statement list on the span |
| Slow query | MikroORM `slowQueryThreshold` | A `warn` record through the same logger as `context.log` | Logs workspace, linked to its trace |
| Transaction | Transaction events (start, commit, rollback) | `relkit.database.transaction` span with a commit or rollback outcome | A bar wrapping the invocation's writes |
| Rows changed | Change sets after each write: type and entity name | Workload counts on the write's record: `creates`, `updates`, `deletes` | Counts per entity on the span |
| Connection open and close | RelKit's own acquire and dispose | `relkit.database.acquire`, `relkit.database.close`, unchanged | Startup and shutdown records |
| Migration run | `relkit db migrate` | The existing `Cli.db.migrate` operation, with one record per migration applied | CLI output and Inspector history |

The operation labels stay a fixed set, as the current code requires. Today's labels are all kept: `acquire`, `close`, `findOne`, `findMany`, `insert`, `update`, `upsert`, `delete`, `transaction`, and `extension` for custom methods. Three are new: `count`, `query` for raw SQL through `database.em`, and `migrate`.

**Attributes on every database span**

- `relkit.database.profile`: `main`, `billing`
- `relkit.database.entity`: `Order` (a bounded set, so safe as an attribute)
- `relkit.database.connection`: `read` or `write`
- For OTLP export, the same facts mapped to OpenTelemetry's `db.*` names

Row ids, parameter values and result rows are never attributes. That matches the existing rule against secrets and high-cardinality values.

**Redaction**

- MikroORM passes statement text and parameters separately. RelKit records the text only.
- Parameters are captured only in `development-redacted` mode, through the existing redaction step and the `maxBytes` limit.
- Driver error messages can contain SQL and row values. The current rule stays: the trace gets a bounded message, and the handler still receives the original error.
- A test seeds a synthetic secret as a query parameter and asserts it appears in no record, diagnostic or exporter payload.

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
| Are replicas used? | Share of statements by `connection` |
| How often do transactions roll back, and where? | Transaction outcome per function |
| Which function touches which data? | Graph edges: function to database, entity to database, view to entity |

**Inspector additions**

1. Entities, views and databases become graph nodes, so the map shows data ownership.
2. A request's trace gets a Database tab listing its statements in order.
3. A Database page ranks slow statements and shows pending migrations per database.

**Events**

- **Published events and commits.** Events published inside a handler are delivered after the database commit and dropped on rollback. The publish record carries which outcome happened. On Postgres, the existing outbox writes them in the same transaction instead.
- **Entity hooks.** Hook runs are counted per entity and hook name; a hook that throws is recorded against the flush span.
- **Audit trail, opt-in.** `audit: true` on an entity records who changed which fields, using `context.auth` and the change set's field names. Values are not recorded.

## Migrating existing apps

Applications move with one command, `relkit migrate`, using the preview, `--write` and `--rollback <receipt>` flow that already exists. Database data and tables are not touched; only source files change, plus one bookkeeping migration.

**What the migration rule does**

1. **Tables to entities.** Each Drizzle table file becomes a `defineEntity` file: column types, nullability, defaults, unique constraints, primary keys, and `.references()` as `belongsTo`.
2. **Column names pinned.** Where an existing column name differs from MikroORM's naming strategy, the rule writes the name explicitly. Better Auth's camelCase columns such as `emailVerified` are the known case.
3. **Service rewritten.** `defineDrizzleService` becomes `defineDatabase`, the `schema` map becomes the `entities` map with the same keys, and connection settings move to a named binding in `relkit.config.ts`.
4. **Query calls left alone.** `findOne`, `findMany`, `insert`, `update`, `upsert`, `delete`, `transaction` and `zodSchemas` keep their names and arguments. The rule edits a call only where a foreign-key column became a relation and its key changed.
5. **Overrides moved.** Each `overrides` entry moves into its entity's `override` with the same body.
6. **Extensions listed for hand work.** Each `defineModel` extension moves into its entity's `extend`, but its body is a raw Drizzle query, so the rule lists it with file and line instead of guessing.
7. **Schema adopted, not recreated.** The rule deletes `drizzle.config.ts`, then records the current schema as an initial migration marked as already executed.
8. **Check.** It generates a second migration and requires it to be empty. If it is not, the entities do not match the real schema, and the rule stops before anything is applied.

Old Drizzle migration files stay in the repository as history and are no longer run.

**Deprecation window**

- **Release N:** `relkit/database` ships. `@relkit/drizzle` still works and prints `RELKIT_DEPRECATED_DRIZZLE` once per process, with a link to the guide.
- **Release N+1:** `@relkit/drizzle` is removed.
- Both can exist in one app during the window. The generated `Relkit.DatabaseContexts` interface already keys database contexts by kind, so the new kind sits beside `drizzle`.

**Better Auth**

- Auth entities are generated from the Better Auth config; the Authentication with Better Auth section has the design.
- For an existing app, the first `relkit auth generate` produces entities that match the current tables, with column names preserved, so the initial migration adopts them unchanged.
- The hand-written `schema/auth.ts` and the raw `create table` statements in the commerce example are deleted.

**Repository samples**

`examples/data-model`, `examples/commerce` and `examples/auth-drizzle` are migrated with the same command, as the contributor guide requires, keeping their data and applied migration history. `auth-drizzle` is renamed.

**After migrating**

Run `relkit check`, the type check, and a fresh `relkit dev --prepare`, which is the same verification the layout migration asks for.

## Phases and gates

The work runs in nine phases, numbered 0 to 8, and nothing new is added until parity with today's behaviour is proven. Both releases in the deprecation window must ship before 1.0.

| Phase | Work | Gate to pass |
| --- | --- | --- |
| 0. Spike | Port `examples/data-model` by hand, with no framework changes kept | Better Auth works, reload p95 stays under 1 s, Node floor decided, Workers result known |
| 1. Approval | OpenSpec change and a decision record. The maturity policy allows no new feature area before 1.0 without an approved change | Change approved; Core and Labs split for each capability written down |
| 2. Core module | `relkit/database`: entity syntax, `defineDatabase`, repositories with the current method names, extend and override, one transaction per invocation; SQLite and Postgres drivers | The data-model tests pass on Bun, Node 22 and Node 24 |
| 3. Telemetry parity | Session spans, statement events, redaction, the fixed label set | Existing Inspector database-call tests pass unchanged; the synthetic-secret test passes |
| 4. Migrations | `relkit db migrate` commands, one folder per database, static migration list in `relkit build`, readiness check for pending migrations | `examples/data-model/tests/migrations.test.ts` passes on the new commands |
| 5. Dependents | Better Auth adapter, entity generation and the auth CLI commands, `@relkit/testing`, the Postgres outbox, `relkit add`, templates and their agent skill references, docs | `bun run prepush:full` is green |
| 6. Migration path | The `relkit migrate` rule, the guide, the deprecation warning; the three samples converted by the command | Release check finds the guide link and rule; samples keep their data and history |
| 7. New capabilities | MongoDB, vector search, replicas with `databaseAccess: "read"`, views, events after commit, filters, audit; each ships as Labs first | Each has tests on every Tier 1 runtime and a docs guide before moving to Core |
| 8. Removal | Delete `@relkit/drizzle` one minor release after phase 6; add the MySQL driver | No package, template or doc mentions Drizzle outside the migration guide |

Phases 2 to 6 are one breaking release. Phase 7 items are independent and can ship in any order afterwards.

**Order within phase 7**

Build tenant filters and events-after-commit first. They are the two features where a framework adds something an ORM alone cannot, and both depend only on the session lifecycle from phase 2.

## Evidence

Fifteen claims in this plan were checked by running code or by reading the installed packages; five things remain untested. All runs used Node 22 on 4 December 2026.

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

**Still untested**

- MikroORM connected to a live Postgres with pgvector. The generated SQL was run directly instead.
- Anything against a live MongoDB.
- A Better Auth adapter on MikroORM, including the schema check.
- The reload budget with entities in the dev loop.
- Cloudflare Workers.

## Open questions

Seven decisions are still open. The first two need an answer before phase 2 starts. Two earlier questions were closed by evidence: the option names for view entities, and how Better Auth applies defaults.

- [ ] **Node floor.** Raise `engines.node` from 22.13 to 22.17, or hold the change until MikroORM's floor is acceptable?
- [ ] **Dependency form.** Is MikroORM core a regular dependency of `relkit`, or bundled into its build so `package.json` lists nothing?
- [ ] **Statements in the waterfall.** The public trace API has no manual start and end, so statements are events on a span. Add an internal way to record a finished span so each statement gets its own bar?
- [ ] **Read-your-own-writes.** After a write, should that user's reads stay on the primary for a few seconds, or is this documented as a limit in the first version?
- [ ] **MySQL timing.** MySQL cannot roll back schema changes, which weakens the migration safety story. Ship it in phase 8 as planned, or leave it out of Core?
- [ ] **One result field for vector search.** Postgres returns a distance and MongoDB a score. Return each under its own name, or convert to one field once the conversion is confirmed?
- [ ] **MongoDB vector search timing.** Ship it with the Postgres path, or only after a run against a live MongoDB with `mongot`?

## Sources

MikroORM facts come from these pages, read on 4 December 2026:

- [MikroORM 7 release notes](https://mikro-orm.io/blog/mikro-orm-7-released): zero-dependency core, Kysely as query runner
- [Upgrading from v6 to v7](https://mikro-orm.io/docs/upgrading-v6-to-v7): Node 22.17 requirement
- [Migrations](https://mikro-orm.io/docs/migrations): snapshot diff, initial migration, MongoDB and MySQL limits
- [Logging](https://mikro-orm.io/docs/logging): `loggerFactory`, `logQuery` fields, slow-query threshold
- [Events and lifecycle hooks](https://mikro-orm.io/docs/events): entity, flush and transaction events
- [Read connections](https://mikro-orm.io/docs/read-connections): replica routing rules
- [Raw queries](https://mikro-orm.io/docs/raw-queries): `execute`, `raw`, `sql`
- [Virtual entities](https://mikro-orm.io/docs/virtual-entities): read-only entities backed by a query
- [better-auth-mikro-orm](https://npmjs.com/package/better-auth-mikro-orm): the community Better Auth adapter

* [Better Auth CLI](https://www.better-auth.com/docs/concepts/cli): `generate` and `migrate`, and which adapters each supports
* [Better Auth organization plugin](https://www.better-auth.com/docs/plugins/organization): the tables and fields used in the example

- [Better Auth database concepts](https://better-auth.com/docs/concepts/database): field options and how `defaultValue` is applied
- [pgvector](https://github.com/pgvector/pgvector): index types, dimension limits, filtering and iterative scans, concurrent index builds
- [pgvector for Node](https://npmjs.com/package/pgvector): the MikroORM types and distance functions
- [MongoDB: how to index fields for vector search](https://www.mongodb.com/docs/vector-search/indexes/vector-search-type.md): filter fields, dimension limit, eventual consistency
- [MongoDB Search and Vector Search for Community Edition](https://www.mongodb.com/products/updates/now-ga-mongodb-search-and-vector-search-for-community-edition/): general availability on self-managed deployments
- [MongoDB self-managed search](https://www.mongodb.com/docs/search/self-managed/current/): the `mongot` process and the `atlas-local` image

RelKit facts come from the repository at version 0.12.0: `packages/drizzle`, `packages/better-auth`, `packages/cli/src/commands/db.ts`, `integrations/packages/postgres/src/drizzle/outbox.ts`, and the observability and versioning docs.
