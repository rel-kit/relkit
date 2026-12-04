# domain-services Delta

## ADDED Requirements

### Requirement: Database service owns lazy persistence

`defineDatabase` SHALL own one non-empty map of entities and views, optional extensions for entities the
application does not own, and one connection that it opens lazily from the application's `database` entry and
closes once, after admitted work drains. It SHALL NOT open a connection during compilation.

#### Scenario: An extension executes in a transaction

- **WHEN** an entity's extension is called inside the database transaction API
- **THEN** its repository is bound to that transaction and the caller supplies only the extension's public
  arguments

#### Scenario: Compilation evaluates the service

- **WHEN** `relkit check` imports the service file
- **THEN** no connection is opened

## MODIFIED Requirements

### Requirement: Every graph-visible domain has one service boundary

Each graph-visible application service domain SHALL contain exactly one service descriptor at `src/services/<domain>/service.ts` in grouped applications or `src/<domain>/service.ts` in previously valid flat applications. `routes` and `platform` SHALL remain reserved non-domain layers. `services` SHALL be an identity-neutral grouping container, not a domain. Plain non-descriptor TypeScript files SHALL remain opaque to independent descriptor evaluation; helper-only folders SHALL NOT require a service boundary merely because they exist. Generic services SHALL retain their graph-visible capability requirement, and specialized database/auth services SHALL retain their existing authoring and lifecycle contracts.

#### Scenario: Domain descriptors are discovered

- **WHEN** functions, events, errors, tasks, jobs, channels, tools, agents, caches, buckets, or other descriptors exist below the selected `orders` service root
- **THEN** the compiler assigns them to `orders` and rejects the project if its boundary is missing, duplicated, or empty of graph-visible capability

#### Scenario: Helpers and specialized services are discovered

- **WHEN** a grouped application contains ordinary helper folders, entity files, and valid database and Better Auth service boundaries
- **THEN** helper and entity folders do not become independent domains and the specialized services remain database/auth services without generic wrappers or new dependency fields

#### Scenario: Grouping or nested boundary is authored

- **WHEN** a service descriptor is declared at `src/services/service.ts` or as a nested independent service beneath an owning service
- **THEN** compilation rejects the unsupported boundary with its source and the permitted service-root shape while ordinary internal subfolders remain valid

### Requirement: Better Auth service uses the application database and route mount

`defineBetterAuthService({ auth })` SHALL accept a Better Auth instance that the application creates
with `betterAuth()`. When the instance sets no database, RelKit SHALL supply its own adapter, bound to the
default database service, at activation; when it sets one, RelKit SHALL use it unchanged. RelKit SHALL serve
the handler at the instance's base path unless `mount: false` is set, and SHALL type the session from the
instance.

#### Scenario: Auth is mounted once

- **WHEN** `auth.ts` exports `betterAuth({ emailAndPassword: { enabled: true } })`, the auth service
  passes it, and `mount: false` is not set
- **THEN** RelKit serves the handler once at `/api/auth`, supplying its adapter on the application's default
  database service and the generated auth entities, without serializing options or callbacks

#### Scenario: Instance brings its own database

- **WHEN** the Better Auth instance configures its own database
- **THEN** RelKit uses that database and adds no auth tables to the application's migrations

#### Scenario: Check opens no connections

- **WHEN** `relkit check` imports the auth file
- **THEN** no network connection or timer is started

#### Scenario: Custom mount

- **WHEN** `mount: false` is set
- **THEN** RelKit serves no auth route until a route module mounts the service's handler

#### Scenario: Missing secret

- **WHEN** `BETTER_AUTH_SECRET` is absent at startup
- **THEN** startup fails with a coded error that names the variable

## REMOVED Requirements

### Requirement: Drizzle service owns lazy persistence

**Reason**: `@relkit/drizzle` is removed. Replaced by "Database service owns lazy persistence".

**Migration**: Rewrite by hand: tables become entities and `defineDrizzleService` becomes `defineDatabase`; the
changelog shows the new form.
