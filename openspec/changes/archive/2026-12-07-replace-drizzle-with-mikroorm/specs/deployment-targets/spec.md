# deployment-targets Delta

## ADDED Requirements

### Requirement: Development services cover every database entry

The `compose.yaml` that `relkit docker` writes SHALL add a MySQL service for a `mysql()` entry, SHALL add a
MongoDB service for a `mongo()` entry, and SHALL use an image with vector search for that service when one of
its entities declares a vector index. Its Postgres service already uses a pgvector image and SHALL NOT change
when a vector field is added. It SHALL write the matching variable to `.env.local` under the rules that apply
to every other service.

#### Scenario: An entity has a vector field

- **WHEN** a developer adds `t.vector(1536)` to a Postgres entity of an application whose `compose.yaml` is
  already written and running
- **THEN** `compose.yaml` needs no change, and `relkit db migrate up` creates the extension and the index

#### Scenario: A MySQL entry

- **WHEN** the application declares `database: { default: mysql() }`
- **THEN** `compose.yaml` holds a MySQL service bound to loopback and `.env.local` holds `MYSQL_URL`

#### Scenario: A MongoDB entry

- **WHEN** the application declares `database: { documents: mongo() }`
- **THEN** `compose.yaml` holds a MongoDB service bound to loopback and `.env.local` holds `DOCUMENTS_MONGO_URL`

### Requirement: The image test applies a migration

The image test SHALL build a generated Postgres app that has a database service with one entity, SHALL show
that the image refuses to become ready while its migration is pending, and SHALL apply the migration with the
migrate entry from the runtime image, and with `relkit db migrate up` from the build stage on a fresh
database, before it runs jobs, events and schedules.

#### Scenario: Image starts before the migration

- **WHEN** the image starts against a new database
- **THEN** it stays not ready with `RELKIT_DB_MIGRATION_PENDING`

#### Scenario: Migration from the runtime image

- **WHEN** the migrate entry runs from the runtime image with the database's variables
- **THEN** the next start becomes ready and the entity's rows can be written

#### Scenario: Migration from the build stage

- **WHEN** `relkit db migrate up` runs in the build stage with the database's variables
- **THEN** the next start becomes ready and the entity's rows can be written

### Requirement: The image test migrates a SQLite app on start

The image test SHALL build a generated SQLite app with one entity and show that its container applies the
migration on start, on a mounted volume, and becomes ready.

#### Scenario: A SQLite image starts

- **WHEN** the SQLite app's container starts on an empty mounted volume
- **THEN** it applies its migration, becomes ready, and keeps the rows after a restart
