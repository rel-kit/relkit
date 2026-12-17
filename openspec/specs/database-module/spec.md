# database-module Specification

## Purpose

Defines `relkit/database`, RelKit's database module built on MikroORM: entities, the database service, typed repositories, the per-invocation transaction with a savepoint per write, raw queries, and derived Standard Schema values. Applications use only RelKit's public API and never import MikroORM.

## Requirements

### Requirement: One database module

RelKit SHALL provide `defineEntity`, `defineView`, `defineDatabase`, `queryBuilder`, `sql`, `raw` and the types `Database`, `Row`,
`Insert`, `Update`, `Page` and `Pagination` from `relkit/database`. Application source SHALL NOT need to import MikroORM or a driver package.
RelKit SHALL NOT export MikroORM's API: `relkit/database/advanced` SHALL NOT exist.

#### Scenario: Application defines its data

- **WHEN** an application defines entities, a database service and queries
- **THEN** every import comes from `relkit/database`, and no file names `@mikro-orm/*` or a database client

#### Scenario: Advanced API is used

- **WHEN** application source imports from `relkit/database/advanced`
- **THEN** it does not type-check, and the changelog names `queryBuilder` and `database.query` in its place

### Requirement: Entities declare fields, relations and methods

`defineEntity(name, fields, options)` SHALL declare an entity's fields, its relations and, in `options`, its
table name, column naming, indexes and `extend`. A relation SHALL be written as a function that
returns `belongsTo` or `hasMany`, so that entities can reference each other. One syntax SHALL serve every
driver. An entity SHALL be registered by name in a database service and SHALL NOT be discovered by scanning
folders.

#### Scenario: Two entities reference each other

- **WHEN** `User` has `memberships: () => t.hasMany(Membership, "user")` and `Membership` has
  `user: () => t.belongsTo(User)`
- **THEN** both type-check, on TypeScript 5.9 and 7

#### Scenario: A relation without the arrow

- **WHEN** a relation is written without the outer function between two entities that reference each other
- **THEN** type-checking fails

#### Scenario: Existing column names

- **WHEN** an entity declares `columns: "preserve"` or pins a column name
- **THEN** queries and generated migrations use the existing names unchanged

### Requirement: The database service registers entities

`defineDatabase({ entities })` SHALL register a non-empty map of entities and views; each key SHALL become a
repository on the database context. It SHALL accept `default` and `id` as the database service does today, and
`extend` for entities the application does not own.

#### Scenario: Entities become repositories

- **WHEN** a service declares `entities: { users: User, memberships: Membership }`
- **THEN** `context.database.users` and `context.database.memberships` are typed repositories

#### Scenario: Two services

- **WHEN** an application defines two database services and one has `default: true`
- **THEN** that one is `context.database`, and both are under `context.databases`

### Requirement: The database service opens from its entry

The service SHALL open its connection lazily from the `database` entry it selects, by the selection rule and
the optional `connection` name, with the driver that the entry's function names, and SHALL close it after
admitted work drains. The readiness check of pending migrations SHALL count as its first use, so a server
opens the connection while it starts. It SHALL NOT accept `client`, `dispose`, a driver name or connection
values.

#### Scenario: Service without connection code

- **WHEN** an application has `database: { default: postgres() }` and `defineDatabase({ entities: { users: User } })`
- **THEN** `context.database.users` works, and the service file holds no connection code

#### Scenario: A removed option

- **WHEN** a service passes `client`
- **THEN** type-checking reports it and names the `database` entry

#### Scenario: Compilation opens nothing

- **WHEN** `relkit check` or `relkit build` evaluates the service
- **THEN** no connection is opened

#### Scenario: No entry is declared

- **WHEN** a database service exists and the application has no `database` entry
- **THEN** `relkit check` fails with `RELKIT_APP_STORE_REQUIRED` and names the key

### Requirement: The pool size is an option of the entry

`postgres()` and `mysql()` SHALL accept `pool: { max }` for the connections of the database service. Postgres
jobs and events SHALL keep their own pool with its own options. The docs SHALL say that one entry can hold
both pools and how to count its connections.

#### Scenario: A pool size is set

- **WHEN** an application declares `database: { default: postgres({ pool: { max: 5 } }) }`
- **THEN** the database service opens at most five connections, and the jobs pool keeps its own size

### Requirement: Repositories keep the method names

Each repository SHALL provide `findOne`, `findMany`, `insert`, `update`, `upsert`, `delete` and, on the database
context, `transaction`, with the argument names they have today. `findMany` SHALL default to a limit of 100.
`upsert` SHALL be atomic. `where`, `orderBy` and `populate` SHALL be MikroORM's formats, passed through
unchanged, including operators, filters on related entities and ordering by several fields.

#### Scenario: An existing call

- **WHEN** a handler calls `database.users.findOne({ where: { id } })` as it did on the Drizzle service
- **THEN** it compiles and returns the row or `null`

#### Scenario: An operator

- **WHEN** a handler calls `findMany({ where: { dueAt: { $lt: now }, status: { $in: ["open", "late"] } } })`
- **THEN** one statement runs and returns the matching rows, at most 100

#### Scenario: A relation is loaded

- **WHEN** a handler passes `populate: ["memberships"]`
- **THEN** the related rows are returned with the row

#### Scenario: Two concurrent upserts

- **WHEN** two invocations upsert the same key at the same time
- **THEN** one row exists and neither call fails with a duplicate-key error

### Requirement: Upsert needs a unique key

The fields of an `upsert`'s `where` SHALL be the entity's primary key or one of its unique constraints or
unique indexes. Any other `where` SHALL be a type error, and SHALL fail at run time with
`RELKIT_DB_UPSERT_KEY`, naming the entity and the fields. `upsert` SHALL NOT fall back to a read and a write.
On a MySQL database, whose statement cannot name the conflict key, `upsert` SHALL also fail with
`RELKIT_DB_UPSERT_KEY` when `create` sets a primary or unique column outside the `where` key.

#### Scenario: A MySQL upsert that could update another row

- **WHEN** a handler on a `mysql()` entry calls `upsert` with `where: { email }` and a `create` that sets the
  primary key
- **THEN** it fails with `RELKIT_DB_UPSERT_KEY` and no row changes

#### Scenario: An upsert on a field that is not unique

- **WHEN** a handler calls `upsert` with a `where` on a field that has no unique constraint
- **THEN** it does not type-check, and a call that reaches run time fails with `RELKIT_DB_UPSERT_KEY` naming
  the entity and the field

### Requirement: Update and delete need a unique key

The fields of the `where` of `update` and `delete` SHALL be the entity's primary key or one of its unique
constraints or unique indexes, as on the Drizzle service. Any other `where` SHALL be a type error, and SHALL
fail at run time with `RELKIT_DB_WRITE_KEY`, naming the entity and the fields. Changes to many rows SHALL go
through `updateMany` and `deleteMany`.

#### Scenario: An update on a field that is not unique

- **WHEN** a handler calls `update({ where: { status: "open" }, data })` and `status` has no unique constraint
- **THEN** it does not type-check, a call that reaches run time fails with `RELKIT_DB_WRITE_KEY`, and no row
  changes

### Requirement: Undefined filter values follow one rule

In the `where` of `findOne`, `findMany` and `count`, a key whose value is `undefined` SHALL be dropped, and
`null` SHALL match rows whose field is null. RelKit SHALL apply this itself and SHALL NOT depend on MikroORM's
default. In the `where` of a write method an `undefined` value SHALL fail before any statement runs: with the
key error on `update`, `delete` and `upsert`, and with `RELKIT_DB_FILTER_UNDEFINED` on `updateMany` and
`deleteMany`.

#### Scenario: An optional filter

- **WHEN** a handler calls `findMany({ where: { status } })` and `status` is `undefined`
- **THEN** rows of every status are returned, not only rows whose status is null

#### Scenario: A bulk delete with an undefined value

- **WHEN** a handler calls `deleteMany({ where: { organizationId } })` and `organizationId` is `undefined`
- **THEN** the call fails with `RELKIT_DB_FILTER_UNDEFINED` and no row is deleted

### Requirement: Bulk methods and raw SQL bypass change tracking

`insertMany`, `updateMany`, `deleteMany` and `database.query` SHALL each run as one statement outside
MikroORM's unit of work. They SHALL fire no entity hook, add no change count per entity and write no audit
record; their record SHALL carry the row count the database reports. The docs SHALL say so beside each method.

#### Scenario: A bulk update

- **WHEN** a handler calls `updateMany` on an entity that has a hook and `audit: true`
- **THEN** one statement runs, no hook fires, no audit record is written, and the span carries the row count

### Requirement: Counting and bulk methods

Each repository SHALL also provide `count`, `findOneOrFail`, `insertMany`, `updateMany` and `deleteMany`. Each
bulk method SHALL run as one statement.

#### Scenario: Many rows are inserted

- **WHEN** a handler calls `insertMany` with 500 rows
- **THEN** one insert statement runs

#### Scenario: A required row is absent

- **WHEN** `findOneOrFail` matches no row
- **THEN** it rejects, and the invocation's transaction rolls back unless the handler catches it

### Requirement: findMany returns a page when given a page number

`findMany` SHALL accept `page` and `perPage` in place of `limit` and `offset`. With `page`, it SHALL return a
page: `rows`, `total`, `page`, `perPage`, `lastPage` and `nextPage`. `total` SHALL count every row the `where`
selects, and `nextPage` SHALL be `null` on the last page. Without `page`, it SHALL return rows as before.

#### Scenario: A page is requested

- **WHEN** a handler calls `findMany({ where: { status: "open" }, page: 3, perPage: 20 })` and 95 rows match
- **THEN** it returns rows 41 to 60, `total: 95`, `lastPage: 5` and `nextPage: 4`

#### Scenario: The last page

- **WHEN** the same call asks for `page: 5`
- **THEN** it returns 15 rows and `nextPage: null`

#### Scenario: A page past the end

- **WHEN** the same call asks for `page: 9`
- **THEN** it returns no rows, `total: 95` and `nextPage: null`

#### Scenario: No page is given

- **WHEN** a handler calls `findMany({ where, limit: 10, offset: 20 })`
- **THEN** it returns rows, as it did before

### Requirement: Pagination arguments are checked

`perPage` SHALL default to 20 and SHALL NOT exceed 100. `page` SHALL be a whole number of at least 1. `page`
together with `limit` or `offset`, and `perPage` without `page`, SHALL NOT type-check. A `page` whose type
includes `undefined` SHALL NOT be typed as returning a page.

#### Scenario: perPage is left out

- **WHEN** a handler calls `findMany({ page: 1 })`
- **THEN** the page holds at most 20 rows and `perPage` is 20

#### Scenario: perPage is too large

- **WHEN** a handler calls `findMany({ page: 1, perPage: 500 })`
- **THEN** the call is rejected and no statement runs

#### Scenario: page and limit together

- **WHEN** a handler calls `findMany({ page: 1, limit: 10 })`
- **THEN** it does not type-check

#### Scenario: An optional page

- **WHEN** a function's input declares `page` as optional without a default and passes it to `findMany`
- **THEN** the result is typed as a page or rows, and it does not type-check as an `Entity.schema.page` output

### Requirement: Pagination reaches list methods, schemas and the client

Every entity and view repository SHALL paginate through `findMany`. A method added in `extend` SHALL be able to
take `page` and `perPage`, typed by `Pagination`, and pass them to `repo.findMany`. `Entity.schema.page` SHALL
be the schema of a page, usable as a function's `output`. `Entity.schema.page` SHALL also be callable with any
row schema, and SHALL then return the schema of a page whose `rows` hold that row schema's shape. The typed
client SHALL need no pagination API.

#### Scenario: An added method paginates

- **WHEN** `Order` declares `open: (pagination: Pagination) => repo.findMany({ where: { status: "open" }, ...pagination })`
- **THEN** `database.orders.open({ page: 2 })` returns a typed page

#### Scenario: A route is paged from the client

- **WHEN** a function declares `page` and `perPage` in its input and `output: Order.schema.page`, and a
  component calls `useRoute(api.orders.listOrders, { input: { status: "open", page: 3, perPage: 20 } })`
- **THEN** the input is typed, and `data.rows`, `data.total` and `data.nextPage` are typed

#### Scenario: A page of a narrowed row

- **WHEN** a function declares `output: Order.schema.page(Order.schema.row.pick("id", "status"))`
- **THEN** its output is a page whose `rows` hold `id` and `status` only, typed and in its JSON Schema

#### Scenario: A page number in the query string

- **WHEN** a client requests `GET /orders?status=open&page=3`
- **THEN** the function receives `page` as the number 3

### Requirement: Extend adds repository methods

`extend` SHALL be a callback that receives the entity's typed repository and returns named methods, which
appear on that repository. A service-level `extend` SHALL do the same for an entity that the application does
not own. An extension SHALL see only its own repository. `defineModel` and `models` SHALL NOT exist.

#### Scenario: An extension is called

- **WHEN** `User` declares `extend: (repo) => ({ byEmailDomain: (domain: string) => repo.findMany({ … }) })`
- **THEN** `database.users.byEmailDomain("acme.com")` is typed and runs on the invocation's session

#### Scenario: An extension inside a transaction

- **WHEN** an extension is called on `tx` inside `database.transaction`
- **THEN** its queries run in that transaction

### Requirement: Extend replaces built-in methods

A method returned by `extend` whose name is a built-in method's SHALL replace that method and SHALL keep its
arguments and its result. The repository passed to the callback SHALL be the built-in one, so a replacement
reaches the method it replaces through it. An `override` option and service-level `overrides` SHALL NOT exist.

#### Scenario: A built-in method is replaced

- **WHEN** `User` declares `extend: (repo) => ({ findOne: async (args) => { … await repo.findOne(args) … } })`
- **THEN** `database.users.findOne` returns the replacement's result, `repo.findOne` inside it runs the
  built-in method, and `findMany` is unchanged

#### Scenario: A replacement changes the signature

- **WHEN** `extend` returns `findOne` with other arguments or another result than the built-in method
- **THEN** the entity does not type-check

#### Scenario: An override option is written

- **WHEN** an entity or a service declares `override` or `overrides`
- **THEN** it does not type-check

### Requirement: One session and transaction per invocation

Each invocation SHALL get its own session for each database it declares, with the repositories bound to it. A
write method SHALL run immediately; the first write SHALL open a transaction on that database. When the
handler returns a value, each open transaction SHALL commit. When the handler throws or returns a declared
error, each open transaction SHALL roll back. A function called by another function in the same process SHALL
join the caller's transaction inside a savepoint.

#### Scenario: A handler returns

- **WHEN** a handler inserts two rows and returns a value
- **THEN** both rows are committed together

#### Scenario: A handler throws after a write

- **WHEN** a handler inserts a row and then throws
- **THEN** the row does not exist afterwards

#### Scenario: A handler returns a declared error

- **WHEN** a handler updates a row and returns a declared error
- **THEN** the update is rolled back

#### Scenario: A handler only reads

- **WHEN** a handler calls only `findOne` and `findMany`
- **THEN** no transaction is opened

#### Scenario: A nested call fails

- **WHEN** a handler writes a row, calls a function that writes a row and returns a declared error, and then
  returns a value
- **THEN** the caller's row is committed and the nested function's row is not

#### Scenario: The caller fails after a nested call

- **WHEN** a nested function writes a row and returns, and the caller then throws
- **THEN** neither row exists afterwards

#### Scenario: Two nested calls at once

- **WHEN** a handler starts two nested functions that write to the same database at the same time
- **THEN** they run one after the other, and a failure of one does not undo the other's writes

### Requirement: Each write runs in its own savepoint

Inside an invocation transaction on a SQL database, each repository write, bulk method and `database.query`
SHALL run in its own savepoint, so a failed call SHALL undo only itself and SHALL NOT abort the transaction.
MongoDB has no savepoints; the `document-databases` capability states its rule.

#### Scenario: A caught constraint error

- **WHEN** a handler on Postgres writes a row, catches a unique-key error from a second `insert`, writes a
  third row and returns
- **THEN** the first and third rows are committed, and no statement fails because the transaction was aborted

### Requirement: Interruption and a failed commit end the invocation safely

An interruption of the invocation, a timeout, a client that aborts the request or shutdown past its grace
period, SHALL roll back each open transaction. The response SHALL be sent only after the commit. A commit that
fails after the handler returned SHALL fail the invocation with `RELKIT_DB_COMMIT_FAILED`: the caller SHALL
receive that error and not the handler's value, and the publishes and triggers held for the commit SHALL be
dropped.

#### Scenario: The client aborts the request

- **WHEN** a handler writes a row and the client aborts the request before the handler returns
- **THEN** the row does not exist afterwards

#### Scenario: The commit fails

- **WHEN** a handler returns a value and the database rejects the commit
- **THEN** the caller receives `RELKIT_DB_COMMIT_FAILED`, no response body carries the handler's value, and
  no held event or job is sent

### Requirement: Long work writes per call

`defineFunction` and `defineEventFunction` SHALL accept `transaction: "invocation" | "per-call"`, with
`"invocation"` as the general default. Under `"per-call"` no invocation transaction SHALL be opened: each write SHALL commit on its own, an
explicit `transaction` SHALL still work, and publishes and triggers SHALL follow the commit of the write before
them. `"per-call"` SHALL be the default for agent functions and streaming routes.

#### Scenario: An agent function writes

- **WHEN** an agent function writes a row, then waits on its model, then writes another row
- **THEN** the first row is committed before the model call starts

#### Scenario: A function opts out

- **WHEN** a function with `transaction: "per-call"` writes two rows and then throws
- **THEN** both rows stay committed

#### Scenario: An event function opts out

- **WHEN** an event function with `transaction: "per-call"` writes a row and then throws
- **THEN** the row stays committed

### Requirement: A transaction held too long is reported

When an invocation transaction stays open longer than `telemetry.database.longTransactionMs`, RelKit SHALL emit
`RELKIT_DB_LONG_TRANSACTION`, naming the function, the database and the time held, and SHALL NOT cut the
transaction.

#### Scenario: A transaction is held too long

- **WHEN** an invocation transaction stays open past `longTransactionMs`
- **THEN** one `RELKIT_DB_LONG_TRANSACTION` diagnostic names the function and the database, and the
  invocation goes on

### Requirement: Rows are results

A row returned by a repository SHALL be a plain result: assigning to it SHALL NOT change the database. Changes
SHALL go through `update` and the other write methods. A read after `insertMany`, `updateMany`, `deleteMany`
or `database.query` in the same invocation SHALL return the database's current values, not rows the session
loaded before. Code that uses the entity manager of `relkit/database/advanced` SHALL follow MikroORM's rules.

#### Scenario: A returned row is changed

- **WHEN** a handler assigns a field of a row from `findOne` and returns
- **THEN** the database is unchanged

#### Scenario: A read after a bulk update

- **WHEN** a handler reads a row with `findOne`, changes it with `updateMany` and reads it again
- **THEN** the second read returns the new values

### Requirement: No transaction spans two databases

RelKit SHALL NOT offer a transaction across two databases. An invocation that opens a transaction on a second
database SHALL produce a diagnostic that names the function, both databases and the risk.

#### Scenario: A handler writes to two databases

- **WHEN** a handler writes to `databases.main` and then to `databases.billing`
- **THEN** each commits on its own, and one diagnostic names the function and both databases

### Requirement: Raw SQL runs through the database

`database.query` SHALL run a statement built with `sql` and return its rows. Each interpolated value SHALL be
bound as a parameter; `raw` SHALL insert trusted text. A raw query SHALL run in the invocation's transaction
when one is open. `query` SHALL exist on SQL databases only.

#### Scenario: Raw SQL with parameters

- **WHEN** a handler calls ``database.query(sql`select … where created_at >= ${since}`)``
- **THEN** the rows are returned, and the value is bound and not interpolated

#### Scenario: A MongoDB database

- **WHEN** a handler calls `query` on a database whose entry is `mongo()`
- **THEN** it does not type-check

### Requirement: The entity manager is not on the database

`database.em` SHALL NOT exist, and no RelKit entry point SHALL hand an application MikroORM's entity manager.
An application SHALL reach the invocation's session through the repositories, `queryBuilder` and
`database.query`, which share its connection, transaction and loaded rows.

#### Scenario: The entity manager is read from the database

- **WHEN** a handler reads `database.em`
- **THEN** it does not type-check

#### Scenario: The entity manager is taken from the advanced module

- **WHEN** a handler imports `entityManager` from `relkit/database/advanced`
- **THEN** it does not type-check; a `queryBuilder` query and a `database.query` statement run in the
  invocation's transaction instead

#### Scenario: The invocation rolls back

- **WHEN** a handler writes through `database.query` and then throws
- **THEN** the write is rolled back with the invocation's transaction

### Requirement: Schemas come from the entity

Each entity SHALL expose `schema.row`, `schema.insert`, `schema.update` and `schema.id`, which follow Standard
Schema and are usable as a function's `input` and `output`. Each SHALL offer `pick`, `omit`, `partial` and `extend`; `extend` SHALL accept fields of
any Standard Schema library. No schema library SHALL be required. `context.database.zodSchemas` SHALL NOT
exist.

#### Scenario: An entity schema is a function input

- **WHEN** a function declares `input: User.schema.insert`
- **THEN** its input is typed and validated from the entity's fields

### Requirement: Date fields cross JSON as text

`schema.insert` and `schema.update` SHALL accept an ISO 8601 string for a date or datetime field and SHALL
give the handler a `Date`. `schema.row` SHALL accept a `Date`, and a response SHALL carry it as an ISO 8601
string. The JSON Schema of such a field SHALL be a string with the `date-time` or `date` format.

#### Scenario: A date in a JSON request

- **WHEN** a route with `input: Order.schema.insert` receives `"dueAt": "2026-12-04T10:00:00Z"`
- **THEN** the input is valid and the handler receives a `Date`

### Requirement: Entity schemas convert to JSON Schema

Each entity schema, and each result of `pick`, `omit`, `partial`, `extend` and `with`, SHALL convert to JSON
Schema through RelKit's `getJsonSchema`, so the OpenAPI document, request inference and the tool schema of
`asTool` and the MCP server use it. A field added with `extend` SHALL convert through its own library, and
SHALL be reported unavailable when that library cannot convert it.

#### Scenario: An entity schema in the API reference

- **WHEN** a route declares `output: User.schema.row.with("memberships")`
- **THEN** the OpenAPI document shows its fields and the populated memberships

#### Scenario: A query string is inferred

- **WHEN** a GET route declares `input: Order.schema.row.pick("totalCents")` and receives `?totalCents=300`
- **THEN** the handler receives the number 300

#### Scenario: An entity schema as a tool

- **WHEN** a function with `input: User.schema.insert.pick("email")` is exposed through `asTool`
- **THEN** the tool's JSON Schema has the `email` field

#### Scenario: A schema is narrowed and extended

- **WHEN** a function declares `input: User.schema.insert.pick("email").extend({ organizationId: z.string().min(1) })`
- **THEN** the input has exactly `email` and `organizationId`, each validated by its own schema

#### Scenario: An application without Zod

- **WHEN** an application uses Valibot and has no `zod` installed
- **THEN** entity schemas and their helpers work

#### Scenario: The removed property

- **WHEN** a handler reads `context.database.zodSchemas`
- **THEN** type-checking reports it and names `Entity.schema.insert`

### Requirement: Entity schemas match the repository's payloads

`schema.insert` SHALL accept what `insert` takes as `data`, `schema.update` what `update` takes, and
`schema.row` what a query returns. `schema.row.with(relation)` SHALL add that populated relation, one level
deep. The types `Row`, `Insert` and `Update` SHALL name the same shapes.

#### Scenario: An update payload

- **WHEN** a function declares `input: User.schema.update`
- **THEN** every field is optional, and the primary key is not accepted

#### Scenario: A populated relation

- **WHEN** a function declares `output: User.schema.row.with("memberships")` and returns a user loaded with
  that relation populated
- **THEN** the output validates and is typed with the memberships

#### Scenario: The flat spelling

- **WHEN** application source reads `User.insert` or `User.row`
- **THEN** it does not type-check

### Requirement: MikroORM comes with RelKit's packages

RelKit's own packages SHALL carry MikroORM and its drivers, at one version that RelKit pins. An application
SHALL NOT need to install, list or import a `@mikro-orm/*` package or a database client. The RelKit package of
an entry SHALL bring its driver: `@relkit/postgres` for `postgres()`, `@relkit/mysql` for `mysql()` and
`@relkit/mongodb` for `mongo()`.

#### Scenario: A database is added

- **WHEN** `relkit add database --driver postgres` runs
- **THEN** the application's manifest gains `@relkit/postgres` and no `@mikro-orm/*` package

#### Scenario: A SQLite application is installed

- **WHEN** an application with a `sqlite()` entry is installed with Bun, npm or pnpm
- **THEN** its manifest names `relkit` and no `@mikro-orm/*` or SQLite package, MikroORM and Kysely come in
  through `relkit`, and no native addon is compiled or downloaded

#### Scenario: One copy of MikroORM

- **WHEN** an application with a Postgres database is installed with Bun, npm or pnpm
- **THEN** one copy of MikroORM's core is loaded at run time

#### Scenario: An application without a database

- **WHEN** an application defines no database service
- **THEN** no ORM code is loaded

### Requirement: Four databases are Core

SQLite, Postgres, MySQL and MongoDB SHALL be supported in Core. A missing RelKit package of an entry SHALL fail
with `RELKIT_DB_DEPENDENCY` and the install command, without an implicit download.

#### Scenario: Maturity table is published

- **WHEN** the maturity page is built
- **THEN** it lists the database module on SQLite, Postgres, MySQL and MongoDB as Core

#### Scenario: A MySQL entry

- **WHEN** an application declares `database: { default: mysql() }` with `mysql()` from `@relkit/mysql`
- **THEN** the database service opens from `MYSQL_URL` through MikroORM's MySQL driver

#### Scenario: The package of an entry is missing

- **WHEN** an application declares a Postgres entry and `@relkit/postgres` is absent
- **THEN** `relkit check` and `relkit build` fail with `RELKIT_DB_DEPENDENCY` and name the package

### Requirement: SQLite uses the runtime's built-in driver

A SQLite entry SHALL use `bun:sqlite` on Bun and `node:sqlite` on Node. An application with a SQLite database
SHALL NOT need a SQLite package or a native build.

#### Scenario: SQLite on Node with npm

- **WHEN** a project created with npm, without Bun, adds a SQLite database
- **THEN** `check`, `dev` and the migration commands work, and no install script compiles or downloads a binary

### Requirement: SQLite dialects come from the runtime adapters

RelKit SHALL depend on `@mikro-orm/sql` and its generic `SqliteDriver`, and SHALL NOT depend on
`@mikro-orm/sqlite`. The Kysely SQLite dialect SHALL come from the runtime adapter: MikroORM's
`NodeSqliteDialect` from `relkit/runtime/node`, and a RelKit-owned `bun:sqlite` dialect from
`relkit/runtime/bun`. `relkit/database` SHALL NOT import `bun:` or `node:` modules.

#### Scenario: Transactions on each dialect

- **WHEN** the data-model tests run on SQLite on Bun and on Node
- **THEN** a query that returns rows, one that returns none, a commit, a rollback and a savepoint each work

#### Scenario: The import boundary

- **WHEN** the boundary check runs
- **THEN** `relkit/database` imports no `bun:` or `node:` module, and no package depends on `better-sqlite3`

### Requirement: The module runs on every Tier 1 runtime

The database module SHALL pass the same tests on Bun, Node 22 and Node 24, on SQLite, Postgres, MySQL
and MongoDB. Every
RelKit package's `engines` SHALL declare Node 22.17 or newer.

#### Scenario: The data-model suite

- **WHEN** the `examples/data-model` tests run on Bun, Node 22 and Node 24
- **THEN** they pass on each

#### Scenario: A MySQL migration fails

- **WHEN** a migration fails on MySQL after one of its statements ran
- **THEN** the command names the migration and does not report a rollback

#### Scenario: An older Node

- **WHEN** a project is installed on Node 22.13
- **THEN** the package manager reports the unsupported engine

### Requirement: Tests use a database of the entry's kind

With fake resource providers, `@relkit/testing` SHALL give each database service a test database of the same
kind as its entry, with every table created from its entities and scoped to the test: in-memory SQLite for a
SQLite entry, an embedded Postgres for a Postgres entry, and a fresh database on the development service for a
MySQL or MongoDB entry. `@relkit/testing` SHALL carry the embedded Postgres. SQLite and Postgres tests SHALL
need no running service.

#### Scenario: A template's tests

- **WHEN** a generated project's tests run with no database running
- **THEN** they pass, and two tests do not see each other's rows

#### Scenario: A MySQL or MongoDB application

- **WHEN** the tests of an application with a MySQL or MongoDB entry run while the `compose.yaml` service is up
- **THEN** they run on a new, uniquely named database of that service, which is dropped afterwards, and the
  developer's own database is unchanged

#### Scenario: The service is down

- **WHEN** those tests run and the service does not answer
- **THEN** the harness fails with `RELKIT_TEST_DATABASE_UNAVAILABLE`, naming the variable, `relkit docker` and
  `docker compose up -d`

#### Scenario: A Postgres-only field

- **WHEN** a Postgres application's entity has a vector column and a Postgres enum, and its tests run
- **THEN** every table is created and the tests can write and search the vector, with no service running

### Requirement: Removed Drizzle spellings name their replacement

`@relkit/drizzle`, `defineDrizzleService`, `defineModel`, the `open…Database` functions and
`context.database.zodSchemas` SHALL NOT exist.
Their use SHALL be a type error and a `relkit check` error that names the replacement. No deprecation warning,
compatibility layer, migration rule or migration guide SHALL exist for them.

#### Scenario: An old service

- **WHEN** an application still imports `defineDrizzleService` from `@relkit/drizzle`
- **THEN** the check fails and names `defineDatabase` from `relkit/database`

#### Scenario: The release is checked

- **WHEN** the release check runs on the breaking changesets
- **THEN** it passes with a changelog entry that shows each old and new form, without a migration rule

### Requirement: Core exposes nothing of MikroORM

No Core entry point SHALL export a MikroORM type, class or error, or name one in its declarations. The base
class of migration files SHALL be RelKit's own. A database error that reaches application code SHALL be a
RelKit error with a `RELKIT_DB_*` code. A repository check SHALL fail when a declaration reachable from a
Core entry point names a `@mikro-orm/*` type.

#### Scenario: A Core declaration names MikroORM

- **WHEN** a pull request makes a type of `relkit/database` refer to a `@mikro-orm/*` type
- **THEN** the repository check fails and names the entry point and the type

#### Scenario: A migration file

- **WHEN** `relkit` generates a migration file
- **THEN** it extends the `Migration` of `relkit/database/migrations`, which is declared by RelKit

#### Scenario: A constraint is violated

- **WHEN** a write breaks a unique constraint
- **THEN** the handler receives a RelKit error with a `RELKIT_DB_*` code and no MikroORM class

### Requirement: A MikroORM upgrade changes nothing for a Core application

RelKit SHALL be able to move to a new MikroORM version, a major included, in any release without a change to
a Core API. Contract tests that name no MikroORM symbol SHALL state the behaviour of Core on every Core
database, and a MikroORM version SHALL move only when they pass on Bun, Node 22 and Node 24.

#### Scenario: RelKit moves to a new MikroORM major

- **WHEN** an application that imports only Core upgrades to that RelKit release
- **THEN** it type-checks and its tests pass without a source change, and no `relkit migrate` rule is needed

#### Scenario: Entities are unchanged across the move

- **WHEN** the migration command runs after the upgrade on entities that did not change
- **THEN** it writes no migration

### Requirement: A query builder RelKit owns

`relkit/database` SHALL export `queryBuilder(database, Entity)` as Core, for joins, grouping and aggregates
on SQLite, Postgres and MySQL. Its methods, its types and the object it returns SHALL be declared by RelKit.
It SHALL run in the invocation's session and transaction. On a `mongo()` database it SHALL NOT type-check.

#### Scenario: An aggregate query

- **WHEN** a handler groups an entity's rows by a field and sums another through `queryBuilder`
- **THEN** it gets one typed row per group, and no import or type names MikroORM

#### Scenario: The invocation rolls back

- **WHEN** a handler reads through `queryBuilder` after a write and then throws
- **THEN** the read saw the write, and the write is rolled back with the invocation

#### Scenario: A MongoDB database

- **WHEN** a handler calls `queryBuilder` with a `mongo()` database
- **THEN** type-checking reports it

### Requirement: The query builder applies filters

An enabled filter of the entity SHALL apply to every query of `queryBuilder`. A filter without its params
SHALL fail with `RELKIT_DB_FILTER_PARAMS` before any statement runs.

#### Scenario: A tenant filter

- **WHEN** a handler queries an entity with a default tenant filter through `queryBuilder`
- **THEN** rows of another tenant are not returned, and without params the query fails closed

### Requirement: The query builder survives a MikroORM change

A release that moves MikroORM SHALL NOT remove, rename or change the types of a method of `queryBuilder`.

#### Scenario: MikroORM renames a method the builder forwards to

- **WHEN** RelKit moves to that MikroORM version
- **THEN** application code that uses `queryBuilder` type-checks and returns the same rows without a change

### Requirement: Imported entities join the bound database service

The entities of an imported service SHALL be registered in the database service the import is bound to
without an entry in that service's `entities` map. Each SHALL take the import's folder as a prefix on
its entity name, its table and its accessor, and SHALL be listed in the Inspector and the generated
types. Relations between entities of one import SHALL keep working.

#### Scenario: A payment entity

- **WHEN** the export has the entity `Payment` with the table `payment`, registered as `payments`, and
  the import's folder is `payments`
- **THEN** the application has the table `payments_payment` and the accessor
  `context.database.paymentsPayments`

#### Scenario: The application has an entity of the same name

- **WHEN** the application has its own entity `Payment` with the table `payment`
- **THEN** both exist side by side and neither changes the other

#### Scenario: A table name is taken

- **WHEN** the application already has a table named `payments_payment`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_CONFLICT` and suggests another folder name

### Requirement: The application reads imported entities and does not write them

The application's repository of an imported entity SHALL offer the read methods only. A write from
outside the import SHALL be a type error and SHALL fail at run time with
`RELKIT_SERVICE_IMPORT_WRITE_DENIED`. Raw SQL is outside this rule.

#### Scenario: A read

- **WHEN** an application function calls `context.database.paymentsPayments.findMany({ limit: 20 })`
- **THEN** it returns typed rows

#### Scenario: A write

- **WHEN** an application function calls `context.database.paymentsPayments.update(…)`
- **THEN** type-checking reports that `update` does not exist, and the same call made untyped fails
  with `RELKIT_SERVICE_IMPORT_WRITE_DENIED` and writes nothing

### Requirement: An imported service reaches only its own entities

Inside an imported service `context.database` SHALL hold the import's own entities, under the keys the
package registered them with, and nothing else of the database service.

#### Scenario: The package's own accessor

- **WHEN** package code calls `context.database.payments.insert(…)` inside the import `payments`
- **THEN** the row is written to `payments_payment`

#### Scenario: An application table

- **WHEN** package code reads `context.database.customers`
- **THEN** the accessor is `undefined`, whatever the application's database service registers

#### Scenario: A hook reads application data

- **WHEN** a hook the import implements declares `databases: ["database"]` and reads `customers`
- **THEN** it reads the application's table, because a hook runs as application code

#### Scenario: A hook writes an imported table

- **WHEN** a hook the import implements calls `context.database.paymentsPayments.update(…)`
- **THEN** type-checking reports that `update` does not exist, and the same call made untyped fails
  with `RELKIT_SERVICE_IMPORT_WRITE_DENIED`, because only the import's own members write its tables
