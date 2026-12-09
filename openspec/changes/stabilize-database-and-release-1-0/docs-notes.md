# Docs notes

The docs site (`apps/docs`) is being rewritten in another session ("Docs Rewrite"). This change does not write or rewrite any page there. Every docs update it needs is listed here instead, so it can be written into the new docs later.

## The rule for this change

- No new page, no rewritten prose and no new example in `apps/docs`.
- One exception: an edit that a repository check forces, kept as small as the check allows. For example a renamed option inside an example that is type-checked, the Labs flag of a guide when its feature moves to Core, or a generated file. Each such edit is listed under "Forced edits" below with its file, so the rewrite can carry it over.
- Outside `apps/docs` this change edits as planned: `README.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/dependencies.md` and `docs/adr/0010-mikroorm-database-module.md`.
- A task that lands something the docs must say adds its line here in the same commit, with the exact names and behaviour as built.

## Updates to write in the new docs

Status is `pending` until the code is merged, then `ready` with the final names.

### New pages

| Page | What it must say | From | Status |
| --- | --- | --- | --- |
| Query builder guide | `queryBuilder(database, Entity)` from `relkit/database`; each method and aggregate helper with the example of the table below; `join` takes a declared relation; it runs in the invocation's transaction and sees its writes; enabled filters apply, to joined entities too, and fail closed with `RELKIT_DB_FILTER_PARAMS` before any statement; it is read-only; not available on MongoDB, because MikroORM has no query builder there (a type error, and `RELKIT_DB_QUERY_DIALECT` from untyped code); when a repository is the better choice (a read by key or a plain list: the repository; a join, grouping or an aggregate: the builder; anything else: `database.query` with `sql`). The method list is the table of decision 26 in `lead-decisions.md`: chain `select`, `where`, `join`, `leftJoin`, `groupBy`, `having`, `orderBy`, `limit`, `offset`; run `all`, `one`, `count`; helpers `count`, `sum`, `avg`, `min`, `max`. Each helper's result: `count` a number, `sum` and `avg` a number or null over no rows, `min` and `max` the field's type or null. `count()` of the builder counts the rows `all` returns without `limit` and `offset`, so a grouped query counts its groups. A field the entity does not hold, a relation not joined, or a `having` on a name `select` does not return is a type error and a `TypeError` before any statement, and `limit(0)` a `TypeError`. `QueryBuilder` is a type only; each method returns a new builder. The worked example is the commerce report `examples/commerce/src/services/sales/helpers/customer-revenue.ts` (revenue per customer in one store). | D13, decision 26, tasks 3.6 and 6.5 | ready |

#### Query builder guide: one example per method

Taken from the contract tests (`packages/relkit/tests/database/contract/query-builder.test.ts` and `query-builder-scope.test.ts`), on an `Order` (`status`, `total`, `customer` belongsTo, filter `tenant`) and a `Customer` (`email`, `tier`, `orders` hasMany). `db` is `context.database.withFilters({ tenant: { organizationId: "acme" } })`.

| Method | Example | Result |
| --- | --- | --- |
| no `select` | `queryBuilder(db, Order).orderBy({ total: "asc" }).all()` | the entity's rows, as `db.orders.findMany({ orderBy: { total: "asc" } })` |
| `select` | `queryBuilder(db, Customer).select({ email: "email", tier: "tier" }).all()` | `{ email: string; tier: "free" \| "paid" }[]` |
| `where` | `queryBuilder(db, Order).where({ status: "paid" }).where({ total: { $gt: 60 } }).select({ total: "total" }).all()` | `[{ total: 100 }]`; a second `where` adds with `and`; `$or` inside one `where` |
| `groupBy`, `sum`, `count()` helper | `queryBuilder(db, Order).select({ status: "status", revenue: sum("total"), orders: count() }).groupBy("status").orderBy({ status: "asc" }).all()` | `[{ status: "cancelled", revenue: 70, orders: 1 }, …]` |
| `join` | `queryBuilder(db, Order).join("customer").select({ tier: "customer.tier", revenue: sum("total") }).groupBy("customer.tier").all()` | revenue per customer tier; `join("customer", { tier: "paid" })` keeps the matching rows only, and without `select` a join only filters |
| `leftJoin`, `max` | `queryBuilder(db, Customer).leftJoin("orders", { status: "paid" }).select({ email: "email", paid: count("orders.id"), last: max("orders.total") }).groupBy("email").all()` | a customer without a paid order is kept: `{ email: "bo@example.com", paid: 0, last: null }` |
| `having` | `queryBuilder(db, Customer).join("orders").select({ email: "email", spent: sum("orders.total") }).groupBy("email").having({ spent: { $gt: 60 } }).orderBy({ spent: "desc" }).all()` | the customers who spent more than 60, highest first; `having` names the outputs of `select` |
| `orderBy`, `limit`, `offset`, `count` | `const page = queryBuilder(db, Order).orderBy({ total: "desc" }).select({ total: "total" }).limit(2).offset(1)`; `await page.all()`; `await page.count()` | `[{ total: 70 }, { total: 50 }]` and `4`: `count` ignores `limit` and `offset`; `orderBy` also takes a list |
| `one`, `avg`, `min`, `max` | `queryBuilder(db, Order).select({ orders: count(), average: avg("total"), smallest: min("total"), largest: max("total") }).one()` | `{ orders: 4, average: 62.5, smallest: 30, largest: 100 }`; `one()` with no row is `null`; `sum` over no rows is `null` |
| `count` of a grouped query | `queryBuilder(db, Order).select({ status: "status" }).groupBy("status").count()` | `3`, the number of groups |
| filters | `queryBuilder(context.database, Order)` without the tenant params | throws `RELKIT_DB_FILTER_PARAMS`; `withFilters({ tenant: false })` reads every tenant |
| transaction | inside `db.transaction(async (tx) => …)`, `queryBuilder(tx, Order).select({ total: sum("total") }).one()` | sees the transaction's own writes and rolls back with it |

### Filters guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| `enabled: true` replaces `default: true` on a filter. A filter takes `where` and `enabled` only: any other option, the old `default` included, is a `TypeError` when the entity is defined, so a misspelled option cannot leave a filter off. | surface review 7 | ready |
| Filter params are typed: a wrong filter name or param does not compile in `withFilters` or a read's `filters`. The params are the parameter of the filter's `where` callback, so the guide's examples annotate it: `where: (params: { organizationId: string }) => ({ … })`. A filter with a fixed `where` takes `true` or `false` only. `database.withFilters` takes the filters of every entity of the service; a name two entities share takes params that fit both. A read's `filters` (`findOne`, `findOneOrFail`, `findMany`, `count`, `findNearest`) takes the filters of its own entity only: to set a filter of an entity loaded through `populate`, use `database.withFilters`. An entity or a service without filters refuses every name. The exported types are `EntityFilter<Entity>` and `FilterParams<Entity>`. | surface review 3 | ready |
| What a filter does not reach: inserts, the insert and key match of `upsert`, `database.query` and the bulk methods. The query builder is filtered. | D1 | pending |
| Which databases offer it: all four, SQLite, Postgres, MySQL and MongoDB, with a relation load filtered on each. | D4, task 4.1 | ready |

### Read replicas guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| A function that only reads has `databaseAccess: "read"`, in place of `database: "read"`; `"write"` is the default. `consistency: "causal" \| "eventual"` is unchanged and is valid only with `databaseAccess: "read"` (otherwise `Function consistency needs databaseAccess: "read"`). The message of `RELKIT_DB_READ_ONLY` names the new option. `access` stays the authorization rule. | surface review 1 | ready |
| The causal token is signed: `v1.<payload>.<signature>`, the payload the base64url of `{"entry":"position"}` and the signature an HMAC-SHA256 over `v1.<payload>` with the key of `RELKIT_CAUSAL_SECRET` (any non-empty text; use a long random value, the same on every server). In production (`RELKIT_ENV` or `NODE_ENV`) an entry with `replicas` does not open without it: the error is `RELKIT_DB_CAUSAL_SECRET`, it names the entry, and the server does not become ready. Development and tests need none: the process signs with a random key of its own, so tokens do not outlive a restart there. To rotate: set `RELKIT_CAUSAL_SECRET_PREVIOUS` to the old value and `RELKIT_CAUSAL_SECRET` to the new one on every server, and remove the previous value once the old tokens no longer matter (a token is replaced at the caller's next write). New tokens are always signed with the current key. The generated client and the cookie are unchanged: they store and resend the text. | D3 | ready |
| A token the server did not sign, of an unknown version, or with an unreadable payload counts as no token: the read function reads from a replica with the reason `no-token`, without waiting. Tokens issued by `0.13` (unsigned) are ignored after the upgrade, so the first read after it may miss a write made just before it. The error page of `RELKIT_DB_CAUSAL_SECRET` is generated from the diagnostics catalog. | D3 | ready |
| The span attribute is `relkit.database.target_reason`, with its six values: `write-function`, `no-replica`, `eventual`, `no-token`, `caught-up`, `replica-behind`. | surface review 6 | ready |
| MySQL needs `gtid_mode=ON`; MongoDB takes one secondary per URL; SQLite has no replicas. | D4 | pending |

### Views guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| `kind: "virtual" \| "view" \| "materialized"` replaces `view: true` and `view: { materialized: true }`. Without `kind` a view is `"virtual"`. The view value still tells its kind as `CustomerTotal.view`, because `kind` on every entity value is `"entity"`. `ViewKind` is exported from `relkit/database`, and `ViewOptions` takes the kind as a type parameter. An unknown option of `defineView`, the old `view` included, is a type error and a `TypeError`. | surface review 2 | ready |
| Which kinds each database offers: SQLite and MySQL `virtual` and `view`, Postgres all three, MongoDB none. A kind a database does not offer stops the service from opening, and its migrations from running, with `RELKIT_DB_VIEW_DIALECT`: any view on a `mongo()` entry, and a `materialized` view on a `sqlite()` or `mysql()` entry. A view in the same `defineDatabase` as an entity with an ObjectId key is also a type error. The types cannot tell a SQLite or MySQL entry from a Postgres one (the entry is chosen in `defineApp`), so a materialized view there is refused when the service opens, not when it compiles. | D4, tasks 1.4 and 4.2, lead decision 29 | ready |

### Hooks and audit guide

| What it must say | From | Status |
| --- | --- | --- |
| The feature is Core, without a Labs badge. | D8 | pending |
| Hook arguments are typed from the entity: `data`, `create` and `update` are its `Insert` or `Update`, `row` its `Row` (or `null` after an update or delete that matched nothing), `where` its `KeyWhere`. All are read-only. The type `EntityHooks<Entity>` is exported from `relkit/database`. | surface review 4 | ready |
| The table is `relkit_audit_records` (a collection of that name on MongoDB). An application that ran `0.13.1` gets the new table from its next generated migration, which also **drops `audit_records` with its rows**. The upgrade note must say so and show how to keep them: replace the two statements with `alter table audit_records rename to relkit_audit_records` and `alter table relkit_audit_records add column key json null`. Migrations skip every other `relkit_*` table (the jobs and events tables); the audit table is the one exception, because it is an entity of the service. | surface review 5 | ready |
| An audit record holds `key`, the primary key of the row as a JSON object by field name: `{"id":123}`, `{"organizationId":"org_1","number":7}` for a composite key, and `{"id":"<24 hex characters>"}` on MongoDB. It is the primary key also when the write selects the row by another unique field, such as an email. A `bigint` and a date in a key are text. It holds no other value of the row. `key` is nullable: records of `0.13.1` have `null`. In SQL on MySQL the column needs backticks, because `key` is a reserved word there. An update or delete that matches no row writes no record, as before. | D3 | ready |
| A release that changes the audit columns says so in its changelog, and the application's next generated migration carries it. `0.14.0` is the first: it renames the table and adds `key`. | D3 | ready |
| What runs no hook and writes no audit record: `database.query` and the bulk methods. | D1 | pending |
| Which databases offer it: all four, SQLite (Bun's and Node's driver), Postgres, MySQL and MongoDB. | D4, task 4.1 | ready |
| The names `AuditRecord` and `relkit_audit_records` are the audit trail's own: in a service with an entity that sets `audit: true`, an entity of that name or on that table stops the service from opening with `RELKIT_DB_AUDIT_NAME`. A service that audits nothing may use them. | task 4.2, lead decision 30 | ready |

### Models guide and API reference

| What it must say | From | Status |
| --- | --- | --- |
| `relkit/database/advanced`, `entityManager` and `orm` are removed. Use the query builder for joins, grouping and aggregates, and `database.query` with `sql` for anything else. Remove every mention and example. | D12, decision 13 | ready |
| The error page of `RELKIT_DB_QUERY_DIALECT` no longer points at `relkit/database/advanced`: on MongoDB the repositories are the only way. `models.mdx` lines 100 to 101 point at `entityManager(database)` today. | task 1.6 | ready |
| Migration files extend the `Migration` of `relkit/database/migrations`, a class RelKit declares. Its members: `name` (the generator sets it to the file name), `up()`, `down()` (throws `This migration cannot be reverted` unless overridden), `isTransactional()` (`true`; override to return `false` for a statement the database refuses in a transaction), `addSql(statement)` (queues SQL text or a statement built with `sql`; the queue runs after `up` or `down` returns) and `execute(statement, parameters?)` (runs now, in the migration's transaction, and returns the rows). A migration file declares no constructor. Existing migration files run unchanged. Not there any more: `getEntityManager`, `getQueries`, `reset`, `setTransactionContext`, the protected `driver`, `config` and `ctx`. `relkit/database/migrations` exports `Migration` and the types `SqlStatement` and `SqlParameter` only; `openMigrations` and its types are in `relkit/database/server`, which applications do not import. | D12, task 3.2 | ready |
| MongoDB migration files extend the `Migration` of `@relkit/mongodb/migrations`, a class RelKit declares: `name`, `up()`, `down()`, `isTransactional()` (`false`), `getDb()` and `getCollection(name)` (the `Db` and `Collection` of the `mongodb` package; `getCollection` takes a collection name only), `createSearchIndex(index)` and `dropSearchIndex(collection, name)`. | D12, task 3.2 | ready |
| `createTestDatabase` of `@relkit/testing` returns a `TestDatabase`: `dialect`, `context` and `close`. The types `TestDatabase`, `TestDatabaseKind` and `TestDatabaseOptions` are exported. | D12, task 3.2 | ready |
| A database failure reaches a handler as a `DatabaseError` of `relkit/database` with a `RELKIT_DB_*` code, never as a class of the ORM. The codes for a failure of the database itself: `RELKIT_DB_UNIQUE_VIOLATION`, `RELKIT_DB_FOREIGN_KEY_VIOLATION`, `RELKIT_DB_NOT_NULL_VIOLATION`, `RELKIT_DB_CHECK_VIOLATION`, `RELKIT_DB_LOCK_CONFLICT` (a deadlock or a lock wait timeout: run the function again), `RELKIT_DB_CONNECTION_FAILED` and `RELKIT_DB_STATEMENT_FAILED` (anything else, such as a missing table, a syntax error in `database.query`, or a value the field does not allow). `error.entity` names the entity, the message names the entity and the method (`RELKIT_DB_UNIQUE_VIOLATION: User insert breaks a unique key; the cause holds the driver's message`) and holds no value of a row; `error.cause` is a plain `Error` named `DatabaseDriverError` with the driver's message and its `code`. They come from every built-in repository method, `database.query`, `database.transaction` (driver failures only; the callback's own error passes through) and the query builder. Example for the guide: catch `RELKIT_DB_UNIQUE_VIOLATION` on insert to answer "email already registered". The error pages are generated from the diagnostics catalog. | D12, task 3.1 | ready |
| `where` takes exactly the operators of `FieldOperators`: `$eq`, `$ne`, `$in`, `$nin`, `$gt`, `$gte`, `$lt`, `$lte`, `$like`, `$ilike`, `$exists`, with `$and`, `$or` and `$not`; `orderBy` takes `"asc"` or `"desc"` per field, or a list of such objects. These are RelKit's and covered by contract tests; do not link to MikroORM's query documentation. `database.query` returns plain objects on every driver. | D12, task 3.1 | ready |
| An application never installs, imports or upgrades MikroORM; a new MikroORM version arrives in an ordinary RelKit release. | D12 | pending |

### Maturity, versioning and roadmap pages

| What it must say | From | Status |
| --- | --- | --- |
| Maturity: filters, read replicas, views, and hooks with the audit trail are Core. | D8 | pending |
| Versioning: RelKit is at 1.0, with the release date in place of the target date; the policy in the present tense; the criteria table kept as the record of what was measured. | D9 | pending |
| Versioning: every deprecated API was removed in `1.0.0`: the three behind a `RELKIT_DEPRECATED_*` code, `z` of `relkit/schema`, and the Inspector's `dropped` and `producerDropped`. | decision 5 | pending |
| Roadmap: remove "What RelKit will not do before 1.0"; a new feature area starts in Labs. | D9 | pending |
| Telemetry reference: `relkit.database.entity` (the entity of a repository call or a hook run), `relkit.database.target` (`primary` or `replica`), `relkit.database.target_reason` (`write-function`, `no-replica`, `eventual`, `no-token`, `caught-up`, `replica-behind`), `relkit.database.replica` (`<entry>.replicas[<index>]`) and `relkit.database.hook` (the hook name on a `relkit.database.hook` span; `<Entity>.<hook>` on the span of a write whose hook failed). The source is the header of `packages/relkit/src/database/database-telemetry.ts`, which the API reference of `relkit/database` is generated from. | D3 | ready |

## Forced edits

Edits this change made in `apps/docs` because a check failed without them.

| File | Edit | Check that forced it |
| --- | --- | --- |
| `apps/docs/content/docs/errors/relkit-db-causal-secret.mdx` | New generated error page of `RELKIT_DB_CAUSAL_SECRET` (task 2.3). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/_snippets/generated/exports/database.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/database.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/functions.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/integrations/mongodb.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/integrations/mysql.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/integrations/postgres.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/public.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/index.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-read-only.mdx` | Regenerated from the source: the names of tasks 2.2 to 2.5 (`databaseAccess`, `kind`, `enabled`, the typed filters and hooks, the signed causal token, the audit `key`, the span attributes). | `bun --cwd=apps/docs run generate:check` |

All ten are generated files, written by `bun --cwd=apps/docs run generate` in phase 2 (2026-12-08); no hand-written page was touched. The rewrite regenerates them with the same command.
| `apps/docs/content/_snippets/generated/exports/database.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): `queryBuilder`, the aggregate helpers and their types added; `relkit/database/advanced` removed. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/database.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): `queryBuilder`, `count`, `sum`, `avg`, `min`, `max` and the query types; `Migration` of RelKit; the `RELKIT_DB_*` codes of `DatabaseErrorCode`; `relkit/database/advanced` removed. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/public.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): the export list without `relkit/database/advanced`, with the query builder. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/_snippets/generated/exports/testing.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): `createTestDatabase` returns `TestDatabase`. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/testing.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): `TestDatabase`, `TestDatabaseKind`, `TestDatabaseOptions`. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/integrations/mongodb.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): the `Migration` class RelKit declares. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/index.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): the seven new codes of task 3.1. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-query-dialect.mdx` | Regenerated once at the end of phase 3 (tasks 3.1, 3.2, 3.5, 3.7): the fix is "Use the repository methods." and the text names `queryBuilder` (lead decision 6). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-unique-violation.mdx` | New generated error page of `RELKIT_DB_UNIQUE_VIOLATION` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-foreign-key-violation.mdx` | New generated error page of `RELKIT_DB_FOREIGN_KEY_VIOLATION` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-not-null-violation.mdx` | New generated error page of `RELKIT_DB_NOT_NULL_VIOLATION` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-check-violation.mdx` | New generated error page of `RELKIT_DB_CHECK_VIOLATION` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-lock-conflict.mdx` | New generated error page of `RELKIT_DB_LOCK_CONFLICT` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-connection-failed.mdx` | New generated error page of `RELKIT_DB_CONNECTION_FAILED` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-statement-failed.mdx` | New generated error page of `RELKIT_DB_STATEMENT_FAILED` (task 3.1). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-view-dialect.mdx` | New generated error page of `RELKIT_DB_VIEW_DIALECT` (task 4.2). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/relkit-db-audit-name.mdx` | New generated error page of `RELKIT_DB_AUDIT_NAME` (task 4.2). | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/errors/index.mdx` | Regenerated in task 4.2: the two new codes. | `bun --cwd=apps/docs run generate:check` |
| `apps/docs/content/docs/api/database.mdx` | Regenerated in task 4.2: `EntitiesCheck` on the `entities` option of `defineDatabase`, `HasObjectId`, `assertDialectCapabilities` and the two codes of `DatabaseErrorCode`. | `bun --cwd=apps/docs run generate:check` |
