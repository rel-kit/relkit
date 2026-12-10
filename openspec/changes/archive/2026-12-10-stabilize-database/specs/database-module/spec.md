## MODIFIED Requirements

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

## ADDED Requirements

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
