# document-databases Specification

## Purpose

Defines MongoDB as a Core database entry of `relkit/database`: `mongo()` on a replica set, a transaction per invocation without savepoints, ObjectId keys, and a refused start on a standalone server.

## Requirements

### Requirement: MongoDB is a database entry

`mongo()` SHALL be a `database` entry, exported from `@relkit/mongodb` with its driver, that reads `MONGO_URL`
for the entry `default` and `<KEY>_MONGO_URL`, then `MONGO_URL`, for any other key. A database service on a
MongoDB entry SHALL offer the same entity syntax and the same repository methods. MongoDB SHALL be Core.

#### Scenario: A document database beside Postgres

- **WHEN** an application declares `database: { default: postgres(), documents: mongo() }` and a service with
  `connection: "documents"`
- **THEN** that service's repositories read and write MongoDB, and the default service is unchanged

#### Scenario: The variable is missing

- **WHEN** the application starts without `DOCUMENTS_MONGO_URL` and `MONGO_URL`
- **THEN** it does not become ready and `RELKIT_PROVIDER_ENV_MISSING` names both

#### Scenario: MongoDB is added

- **WHEN** `relkit add database --driver mongo` runs
- **THEN** the manifest gains `@relkit/mongodb` and no `@mikro-orm/*` or `mongodb` package

### Requirement: MongoDB keeps the transaction of an invocation

On MongoDB, writes of one invocation SHALL commit and roll back together as on every other database. A
MongoDB server that cannot run transactions SHALL keep the application not ready, with a coded error that says
a replica set is needed. The development service that `relkit docker` writes SHALL be a single-node replica
set.

#### Scenario: A handler throws after a write

- **WHEN** a handler inserts a document and then throws
- **THEN** the document does not exist afterwards

#### Scenario: A standalone server

- **WHEN** the application starts against a MongoDB server without a replica set
- **THEN** it does not become ready, and the error names the entry and says a replica set is needed

### Requirement: MongoDB has no savepoints

On MongoDB a failed write aborts the transaction. A write that fails inside an invocation transaction SHALL
roll that transaction back and fail the invocation with `RELKIT_DB_TRANSACTION_ABORTED`, even when the handler
catches the error. A nested function call SHALL join the caller's transaction without a savepoint, so its
failure SHALL fail the caller too. The docs SHALL state both, and that `transaction: "per-call"` lets a
function go on after a failed write.

#### Scenario: A caught duplicate-key error

- **WHEN** a handler on MongoDB writes a document, catches a duplicate-key error from a second insert and
  returns a value
- **THEN** no document is written, and the caller receives `RELKIT_DB_TRANSACTION_ABORTED`

#### Scenario: A nested call fails

- **WHEN** a handler on MongoDB writes a document and calls a function that fails after a write
- **THEN** neither document exists afterwards

### Requirement: MongoDB runs on every Tier 1 runtime

The repository methods on MongoDB SHALL pass the same tests on Bun, Node 22 and Node 24 against a live MongoDB,
and MongoDB SHALL have a docs guide. Jobs, schedules and durable events SHALL still need a Postgres entry.

#### Scenario: The data-model suite on MongoDB

- **WHEN** the repository tests run against a live MongoDB on Bun, Node 22 and Node 24
- **THEN** they pass on each

#### Scenario: Jobs with only MongoDB

- **WHEN** an application with a job declares only a MongoDB entry
- **THEN** `relkit check` fails with `RELKIT_APP_STORE_REQUIRED` and names a Postgres `database` entry

### Requirement: MongoDB migrations are written by hand

`relkit db migrate create` SHALL write a blank migration for a MongoDB service, because no schema diff exists
for it. `relkit db migrate up` SHALL create the declared indexes of every entity registered in the service
before it runs the migrations, the entities of imported services bound to that service included under their
prefixed collection names, so an application never writes an imported entity's migration by hand.

#### Scenario: A migration is created for MongoDB

- **WHEN** `relkit db migrate create --database documents` runs
- **THEN** a blank migration file is written and the output says it must be filled by hand

#### Scenario: An import is bound to MongoDB

- **WHEN** an import whose export supports MongoDB is bound to `documents` and
  `relkit db migrate up --database documents` runs
- **THEN** the import's prefixed collections exist with their declared indexes, and the migration file
  `relkit db migrate create` wrote for them is blank

#### Scenario: An upgrade adds an index

- **WHEN** an imported package is upgraded to a version that declares one more index and
  `relkit db migrate up --database documents` runs
- **THEN** that index is created on the import's collection, with no migration file written for it
