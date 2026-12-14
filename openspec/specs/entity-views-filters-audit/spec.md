# entity-views-filters-audit Specification

## Purpose

Defines the Labs entity capabilities of `relkit/database`: filters that decide which rows are visible (tenant filters first), read-only views, entity hooks, and an audit trail of changed field names, each moving to Core only by the stated rule.

## Requirements

### Requirement: Filters decide which rows are visible

An entity SHALL accept `filters`, each a named `where` that MAY be on by default. An enabled filter SHALL apply
to every query of that entity and to relation loading.

#### Scenario: A default filter

- **WHEN** `User` declares `filters: { active: { where: { active: true }, default: true } }`
- **THEN** `findOne`, `findMany` and a populated relation return active users only

#### Scenario: A replaced method is not a filter

- **WHEN** an entity replaces `findOne` in `extend` to hide rows and declares no filter
- **THEN** `findMany` still returns those rows

### Requirement: Views are read-only entities

`defineView` SHALL declare a virtual entity backed by a query, or a database view, optionally materialized on
Postgres. A view SHALL be registered in `entities` and SHALL have a read-only repository.

#### Scenario: A view is queried

- **WHEN** a handler calls `findMany` on a registered view
- **THEN** rows are returned, and the repository has no write method

### Requirement: Entity hooks are counted

An entity SHALL accept lifecycle hooks. Each hook run SHALL be counted per entity and hook name, and a hook
that throws SHALL be recorded against the write that ran it.

#### Scenario: A hook throws

- **WHEN** a hook throws during a write
- **THEN** the write fails, the invocation's transaction rolls back, and the record names the entity and the
  hook

### Requirement: The audit trail records fields, not values

An entity with `audit: true` SHALL record, for each change, who made it, from `context.auth`, which row it
was, by its primary key, and which fields changed. It SHALL NOT record any other value.

#### Scenario: A row is updated

- **WHEN** a signed-in user updates two fields of an audited entity
- **THEN** one audit record names the user, the entity, the row's primary key and the two fields, and holds
  no other value

#### Scenario: A write addressed by another unique key

- **WHEN** a handler updates an audited row that it selects by a unique field such as an email
- **THEN** the audit record holds the row's primary key and not that field's value

### Requirement: These capabilities are Core

Filters, views, entity hooks and the audit trail SHALL each be a Core feature of `relkit/database`, tested on
Bun, Node 22 and Node 24 by a workflow the nightly run executes. Each SHALL be tested on every database that
offers it. Where a database does not offer one, declaring it SHALL be a type error or a coded error at start,
and its guide SHALL say so.

#### Scenario: A capability is not offered on a database

- **WHEN** an application declares a materialized view on an entry that is not `postgres()`
- **THEN** it is reported before the server serves a request, and the views guide names the limit

#### Scenario: A view on MongoDB

- **WHEN** an application declares a view of any kind in a service of a `mongo()` entry
- **THEN** it does not type-check, a server that opens it fails to start with a coded error, and the views guide names the limit

#### Scenario: One database loses its test

- **WHEN** a pull request removes the test of a capability on one database that offers it
- **THEN** the coverage check fails and names the feature and the database

#### Scenario: A Core capability loses its tests

- **WHEN** a pull request removes the Tier 1 tests of one of the four
- **THEN** the coverage check fails and names the feature

### Requirement: A filter without its params fails closed

A filter whose `where` is built from params and that is on without them SHALL fail with
`RELKIT_DB_FILTER_PARAMS` before any statement runs, including through a relation load. Inserts, the insert and
key match of `upsert`, and `database.query` SHALL NOT be filtered, and the filters guide SHALL say so.

#### Scenario: A tenant filter has no tenant

- **WHEN** a handler reads an entity whose default tenant filter received no params
- **THEN** the read fails with `RELKIT_DB_FILTER_PARAMS` and no statement reaches the database

### Requirement: The paths outside a capability are named

`database.query` and the bulk methods SHALL be the only ways to read or write an entity without its filters,
its hooks and its audit record, and the guide of each capability SHALL name them. Every other read, the query
builder included, SHALL apply an enabled filter or fail closed.

#### Scenario: A tenant filter and the query builder

- **WHEN** a handler reads an entity with a default tenant filter through `queryBuilder`
- **THEN** rows of another tenant are not returned, and without params the read fails with
  `RELKIT_DB_FILTER_PARAMS`

#### Scenario: A raw statement

- **WHEN** a handler reads the entity's table with `database.query`
- **THEN** no filter applies, and the filters guide says so

### Requirement: Audit records are durable

The audit trail SHALL be stored in the table `relkit_audit_records` of the service. A release that changes its columns SHALL say so in its changelog, the application's next generated migration
SHALL carry the change, and a release that is not a major SHALL NOT drop a column that holds data. A write, its hooks and its audit record SHALL succeed or fail together.

#### Scenario: Records of an earlier release are read

- **WHEN** an application upgrades with audit records written by an earlier release
- **THEN** the records are still read after the application's generated migration ran, with an empty key
  where the earlier release stored none

#### Scenario: The audit insert fails

- **WHEN** the audit record of a write cannot be stored
- **THEN** the write is undone with it
