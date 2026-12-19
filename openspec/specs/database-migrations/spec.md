# database-migrations Specification

## Purpose

Defines `relkit db migrate`: migrations generated from the entity diff, one history per database service, never applied implicitly, with RelKit's own tables and an old Drizzle log kept out of every diff, and adoption of an existing schema with `create --initial`.

## Requirements

### Requirement: Migration commands

The CLI SHALL provide `relkit db migrate create`, `up`, `down` and `status`, each with `--database <service>`
to pick one database service. `create` SHALL accept `--name` and `--initial`; `up` and `down` SHALL accept
`--to`; `status` SHALL accept `--check`. The commands SHALL NOT start the application or the Inspector.

#### Scenario: A migration is created and applied

- **WHEN** a developer changes an entity, runs `relkit db migrate create` and then `relkit db migrate up`
- **THEN** one migration file is written by the first command and applied by the second

#### Scenario: Two database services

- **WHEN** an application has two database services and `--database billing` is given
- **THEN** only the history of `billing` is read and written

#### Scenario: Status with nothing pending

- **WHEN** `relkit db migrate status` runs with no pending migration
- **THEN** the output says the database is up to date

### Requirement: Migrations come from the entity diff and are never applied implicitly

`create` SHALL write a migration from the difference between the entities and the last recorded schema.
`relkit add`, `relkit auth generate`, `relkit dev`, `relkit build` and server startup SHALL NOT apply a
migration.

#### Scenario: Nothing changed

- **WHEN** `create` runs and the entities match the recorded schema
- **THEN** no migration is written, and the command says so

#### Scenario: A server starts with a pending migration

- **WHEN** a server starts while a migration is pending
- **THEN** it applies nothing

### Requirement: One history per database service

Each database service SHALL keep one ordered, Git-trackable history beneath its own folder,
`src/services/<service>/migrations`, with the recorded schema. Auth and business entities of one service SHALL
share that history.

#### Scenario: Auth is added to an existing service

- **WHEN** auth entities are generated for a service that already has an applied migration
- **THEN** the existing history is unchanged and the auth tables come in a later migration of the same history

### Requirement: RelKit's own tables are outside the diff

A generated migration SHALL NOT create, change or drop the tables of RelKit's Postgres jobs and events backend,
the migration log, or a migration log left by Drizzle.

#### Scenario: A database with jobs and events

- **WHEN** a migration is created for a Postgres database that also holds the `relkit_*` tables
- **THEN** the migration contains no statement for them

### Requirement: An existing schema is adopted

`create --initial` SHALL record the current entities as the first migration, and SHALL mark it as executed
when the database already holds the tables, without changing a table or a row. `status --check` SHALL fail
with `RELKIT_DB_SCHEMA_DRIFT` when the entities and the recorded schema differ, and name the tables and
columns that differ.

#### Scenario: A sample that Drizzle migrated

- **WHEN** `create --initial` runs against a database whose tables the old Drizzle migrations created
- **THEN** no table or row changes, and a later `up` applies nothing twice

#### Scenario: Entities do not match the tables

- **WHEN** an entity lacks a column that the adopted table has
- **THEN** `status --check` exits non-zero and names the table and the column

### Requirement: The build lists migrations and readiness waits for them

`relkit build` SHALL include each database service's migration list in its output. A server whose database has
a pending migration SHALL NOT report ready, in development and in production, and SHALL fail with
`RELKIT_DB_MIGRATION_PENDING`, naming the database service, the count and `relkit db migrate up`. The server
SHALL open the connection while it starts to read the migration log; a failed connection SHALL keep it not
ready.

#### Scenario: A built server with a pending migration

- **WHEN** a production build starts against a database that lacks its newest migration
- **THEN** `/healthz` stays 503 and the diagnostic names the service and the command

#### Scenario: Migrations are applied from the image's build stage

- **WHEN** `relkit db migrate up` runs in the build stage of the image and the server is started again
- **THEN** the server reports ready

### Requirement: Migrations the build does not know are reported

When the database holds applied migrations that the build does not list, as after a rolled-back deploy, the
server SHALL report ready, SHALL write one `warn` record `RELKIT_DB_MIGRATION_UNKNOWN` naming the service and
the unknown migrations, and SHALL NOT run `down`.

#### Scenario: A rolled-back deploy

- **WHEN** a server starts against a database that holds one migration newer than its build lists
- **THEN** it reports ready, logs `RELKIT_DB_MIGRATION_UNKNOWN` with that migration's name, and changes no
  table

### Requirement: The build can migrate without the CLI

`relkit build` SHALL write a migrate entry beside the server, `.relkit/build/server/migrate.js`, that applies
the listed migrations of every database service, `up` only, with the production install alone. It SHALL use
the codes, the JSON result and the exits of `relkit db migrate up`.

#### Scenario: The runtime image migrates a Postgres database

- **WHEN** the migrate entry runs from the runtime image, which has no CLI, against a database with a pending
  migration
- **THEN** the migration is applied, and the next server start reports ready

### Requirement: Only one migrator runs at a time

`relkit db migrate up` and the migrate entry SHALL hold a lock in the database while they apply migrations on
Postgres, MySQL and MongoDB, so that a second run waits and then finds nothing pending.

#### Scenario: Two replicas migrate at once

- **WHEN** two containers of one deploy run the migrate entry at the same time
- **THEN** each migration is applied once, and both runs exit with success

### Requirement: The deployment page covers a host without a pre-deploy step

The deployment page SHALL show how to run the migrate entry and then the server in one command, for a host
that offers no pre-deploy step, and SHALL say that the lock makes this safe with several replicas.

#### Scenario: A host with no pre-deploy step

- **WHEN** a reader's host can only start the container
- **THEN** the page gives the command that migrates and then starts the server

### Requirement: A SQLite container migrates on start

The start entry that `relkit build` writes, `server/start.js`, SHALL apply the pending migrations of every
`sqlite()` entry and then start the server. It SHALL apply nothing for an entry of another kind. The
`Dockerfile` that `relkit docker` writes SHALL be the same for every kind of entry.

#### Scenario: A SQLite application starts

- **WHEN** the container of a SQLite application starts with a pending migration on its mounted volume
- **THEN** the migration is applied before the server starts, and the server reports ready

#### Scenario: A SQLite entry that is not the default

- **WHEN** `database` is `{ default: postgres(), local: sqlite() }` and `local` has a pending migration
- **THEN** the start entry applies it, and applies nothing on `default`

#### Scenario: The Dockerfile is older than the database

- **WHEN** a `Dockerfile` was written before the application had a database, and a SQLite database is added
- **THEN** the image built from the unchanged `Dockerfile` applies the migration on start

### Requirement: Migration codes and results are kept

`RELKIT_DB_CONFIG`, `RELKIT_DB_DEPENDENCY`, `RELKIT_DB_HISTORY` and `RELKIT_DB_MIGRATE_FAILED` SHALL keep their
meaning. A history that cannot be read SHALL fail before the database is opened, without creating an empty
history.

#### Scenario: The history is unreadable

- **WHEN** a migration folder holds a file the migrator cannot read
- **THEN** the command fails with `RELKIT_DB_HISTORY` and opens no connection

### Requirement: Imported entities are in the application's migrations

`relkit db migrate create` SHALL include the entities of imported services in the diff of the database
service they are bound to, and the migration SHALL be the application's: written into its history and
never applied implicitly. No migration SHALL be read from a package.

#### Scenario: The first migration of an import

- **WHEN** an application imports a service with two entities and runs `relkit db migrate create`
- **THEN** the migration creates the two prefixed tables and nothing else

#### Scenario: A package upgrade adds a column

- **WHEN** an imported package is upgraded to a version whose entity has a new column
- **THEN** `relkit check` reports `RELKIT_DB_MIGRATION_PENDING`, naming the import and its installed
  version, and `relkit db migrate create` writes a migration that adds the column

### Requirement: Existing tables can be adopted under the prefix

When the recorded schema has tables with the unprefixed names of an import's entities, the migration
SHALL be able to rename them to the prefixed names instead of creating new tables, on request. The same
SHALL apply when an import's folder is renamed.

#### Scenario: A service that was internal

- **WHEN** an application that has the table `payment` imports the service into `payments` with
  `relkit add service payments --from relkit-moyasar --adopt-tables`
- **THEN** the migration renames `payment` to `payments_payment` and keeps its rows

#### Scenario: No request to adopt

- **WHEN** the same import is added without `--adopt-tables`
- **THEN** the migration creates `payments_payment`, leaves `payment` alone, and the output says the
  unprefixed table exists

### Requirement: Dropping an import's tables is a migration

Removing an import SHALL leave its tables in place. Dropping them SHALL be a migration written on
request, which the application applies like any other.

#### Scenario: Removal with the drop flag

- **WHEN** `relkit remove service payments --drop-tables` runs
- **THEN** a migration that drops the import's tables is written and not applied
