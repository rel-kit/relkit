# deployment-targets Specification

## Purpose

Defines how RelKit applications are built for production and deployed to supported hosts, starting
with a portable container image and Railway.

## Requirements

### Requirement: Production container image

The image built from the `relkit docker` files SHALL run as a non-root user, keep no durable application
state on the container's disk, expose the health endpoints and drain on SIGTERM.

#### Scenario: Container is replaced

- **WHEN** the container is replaced during a redeploy
- **THEN** no jobs, events or schedules are lost, because durable state lives in the configured backend

### Requirement: Docker files command

`relkit docker` SHALL write a `Dockerfile` that builds the application from source and a
`.dockerignore`, for Bun or Node, and no host file or workflow. The lockfile SHALL select Bun, npm or pnpm; npm and pnpm
SHALL use Node images only. A file that differs SHALL stop the command before any
write unless `--force` is given, and a project without exactly one supported lockfile, or `--runtime bun` without
`bun.lock`, SHALL stop it with `RELKIT_DOCKER_LOCKFILE_REQUIRED`.

#### Scenario: A lockfile RelKit does not support

- **WHEN** the project has only `yarn.lock`, or its lockfile is in a workspace root above the project
- **THEN** the command stops with `RELKIT_DOCKER_LOCKFILE_REQUIRED` and names the supported lockfiles and
  where one must be

#### Scenario: Files are written

- **WHEN** a developer runs `relkit docker --runtime node`
- **THEN** both files exist, the image builds with `docker build .`, and no host file or workflow is written

#### Scenario: Project was created with npm

- **WHEN** only `package-lock.json` exists
- **THEN** the files use npm and Node images, without a Bun image

#### Scenario: The user changed the Dockerfile

- **WHEN** the existing `Dockerfile` differs and `--force` is absent
- **THEN** the command names the file and changes nothing

### Requirement: The image installs before it copies the source

The `Dockerfile` SHALL copy the manifest, the lockfile and the package manager's own files, install, and only
then copy the source, so that a source change does not repeat the install. pnpm SHALL be installed at one
exact version: the project's `packageManager` field, else the version RelKit pins.

#### Scenario: Only source changed

- **WHEN** the image is built again after an edit to a source file
- **THEN** the install layers come from the build cache

### Requirement: The image starts through the build's start entry

`relkit build` SHALL write a start entry beside the server, and the `Dockerfile` SHALL start the container
with it. A later RelKit release MAY add steps to that entry, so a `Dockerfile` written once stays correct.

#### Scenario: Container starts

- **WHEN** the container starts
- **THEN** the start entry starts the server, and `/healthz` answers when it is ready

### Requirement: Development services file

`relkit docker` SHALL also write a `compose.yaml` with one service for each kind of store the application
declares, bound to loopback, and SHALL add the matching connection variables to `.env.local` without changing
a name it already holds. The Postgres service SHALL use an image with pgvector. It SHALL NOT start, stop or
track containers. A `compose.yaml` that differs SHALL be
left unchanged, and the missing service and variables printed.

#### Scenario: Application with a database and a cache

- **WHEN** a developer runs `relkit docker`, then `docker compose up -d`, then `relkit dev`
- **THEN** the application uses that Postgres and Redis with no edit to its configuration

#### Scenario: No stores

- **WHEN** the application declares no store
- **THEN** no `compose.yaml` is written

#### Scenario: The user changed the file

- **WHEN** `compose.yaml` differs and a new store was added
- **THEN** the file is unchanged and the command prints the service and variables to add

### Requirement: Host needs are stated

The deployment guide SHALL list what a host must provide, and SHALL state that function-style container
hosts without an always-on mode do not support jobs, schedules, events and WebSockets.

#### Scenario: Reader picks a function-style host

- **WHEN** a reader checks whether jobs run there
- **THEN** the guide says they are not supported and why

### Requirement: The image is tested without a cloud

One test SHALL build the image of a generated app on Bun and on Node and run its jobs, events and a
schedule on Postgres across a restart and with two instances, in the pull request checks for the paths that
affect it and for every release candidate, with its services started from the generated `compose.yaml`. Pull requests SHALL cover Bun and npm; release candidates SHALL also
cover pnpm.

#### Scenario: Image test passes

- **WHEN** the test replaces the container and then runs two instances
- **THEN** each job, event delivery and schedule occurrence completes once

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
