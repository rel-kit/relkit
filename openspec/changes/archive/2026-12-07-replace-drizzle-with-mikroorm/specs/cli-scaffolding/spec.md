# cli-scaffolding Delta

## ADDED Requirements

### Requirement: Migration execution reads the database services

Generated applications SHALL expose db:generate and db:migrate commands that run `relkit db migrate create` and `relkit db migrate up`. The installed `relkit db migrate` commands SHALL read the application's database services, their entities and their `database` entries, and SHALL NOT accept `--config` or read a `drizzle.config.ts`. Reusable runner implementation SHALL reside in RELKIT tooling rather than copied application scripts. SQLite, PostgreSQL and MySQL SHALL work on Bun and on Node.

#### Scenario: A database service is selected

- **WHEN** a developer invokes `relkit db migrate status --database billing` or requests its help
- **THEN** execution uses that service's entry and history, and help documents the option, its default, and existing CLI output/exit conventions
- **AND** the command does not start the application or inspector or change the separate layout-migration command

#### Scenario: The removed option is given

- **WHEN** a developer runs `relkit db migrate --config drizzle.config.ts`
- **THEN** it fails with a usage error that names `relkit db migrate up`

#### Scenario: SQLite migration is run from a generated project

- **WHEN** a developer runs db:migrate with valid persistent SQLite configuration
- **THEN** the installed tooling applies pending migrations, closes its connection, and exits without requiring a copied runner

#### Scenario: Configuration cannot identify a persistent target

- **WHEN** the entry's connection variable is missing or SQLite is configured with an empty or in-memory target
- **THEN** migration exits nonzero with an actionable diagnostic without silently selecting another database or exposing secrets

#### Scenario: Migration history is missing or incompatible

- **WHEN** the service's history cannot be read by the migrator
- **THEN** execution fails before opening the target database, reports the appropriate generation or compatibility action, and does not initialize an empty history, reset the log, or silently select another directory

#### Scenario: PostgreSQL or MySQL migration is run

- **WHEN** a developer runs the generated migration commands against a PostgreSQL or MySQL database
- **THEN** the installed tooling uses the entry's target and service-owned history and reports errors with a nonzero exit status

### Requirement: Starters install only what was selected

Minimal/API starters SHALL include only actual core, development compiler/CLI, general testing and typechecking requirements. Agent and optional database/auth/jobs selections SHALL add their actual requirements. Inspector dependency/configuration SHALL be omitted unless selected; explicitly chosen frontend functionality SHALL be preserved. No dependency patch SHALL be registered for a database.

#### Scenario: A database is selected

- **WHEN** a scaffold selects a database
- **THEN** the RelKit package of its entry is added, the manifest names no `@mikro-orm/*` package or database client, and no dependency patch is registered

#### Scenario: No database is selected

- **WHEN** a scaffold selects no database
- **THEN** the project's manifest names no database package

## MODIFIED Requirements

### Requirement: Database and authentication scaffolds are complete

Database scaffolding SHALL generate one database service with `defineDatabase`, a non-empty entity, the `database` entry of the application for the driver chosen with `--driver`, blank environment examples, ignore rules, the RelKit package of that driver, and generate/migrate scripts without running migrations. It SHALL reuse a `database` entry that exists, and SHALL NOT accept an `orm` option. Authentication scaffolding SHALL use Better Auth, reuse or chain database creation, generate the auth entities from the Better Auth config instead of the generic entity when chained, enable email/password authentication, declare blank secret examples, and mount the default `/api/auth` catch-all route without generating secrets.

#### Scenario: SQLite database is added with defaults

- **WHEN** `add database` is resolved headlessly without a driver
- **THEN** it adds `database: { default: sqlite() }`, a database service with an `items` entity, and reports the migration commands as next steps

#### Scenario: Auth is added without a database

- **WHEN** Better Auth is added to a project without a database service
- **THEN** the same transaction creates the selected database with the generated auth entities and omits the generic `items` entity

#### Scenario: The entry exists

- **WHEN** `add database` runs in an application that already declares a `database` entry
- **THEN** the entry is reused and the configuration is not edited

#### Scenario: A removed option

- **WHEN** `relkit add database --orm drizzle` is run
- **THEN** it fails with a usage error before any write and names `--driver`

### Requirement: Migration results follow invocation ownership and output conventions

Migration execution SHALL emit one secret-safe result in JSON mode and join owned connection/process cleanup before success. Usage/configuration failures SHALL exit 2, operational failures 1, and interruption 130. Failed SQL SHALL NOT be automatically retried or reported as rolled back unless the selected driver proves rollback.

#### Scenario: Tooling writes diagnostic output during a JSON invocation

- **WHEN** entity evaluation or the migrator writes output while `relkit db migrate up --json` runs
- **THEN** stdout contains exactly one structured success/failure object, diagnostics do not expose connection values, and success identifies command, driver, database service and migration folder without invented applied-migration counts

#### Scenario: Execution fails or is interrupted

- **WHEN** SQL execution fails or the invocation is cancelled
- **THEN** owned connections and child processes are cleaned up, the command reports the corresponding failure exit, and it does not claim successful application or automatic reversal of already-applied SQL

#### Scenario: Help is requested

- **WHEN** migration help is requested without a valid database entry
- **THEN** help renders without evaluating entities, opening a connection, or launching a migration worker

### Requirement: Commands explain missing prerequisites

A command whose prerequisite is missing SHALL fail with a `RELKIT_*` code and the command that produces the prerequisite. A failed configuration load SHALL show the configuration's own message. An unknown command SHALL be reported as unknown, with the available commands.

#### Scenario: Start without a build

- **WHEN** `relkit start` runs and no build exists
- **THEN** the diagnostic names `relkit build`

#### Scenario: Migration configuration throws

- **WHEN** `relkit db migrate up` runs and loading the application's configuration throws because a variable is unset
- **THEN** the diagnostic includes that message

#### Scenario: Nothing to migrate

- **WHEN** `relkit db migrate up` runs with no pending migration
- **THEN** the output says the database is up to date

## REMOVED Requirements

### Requirement: Migration execution is owned by RELKIT tooling

**Reason**: It describes drizzle-kit: `--config`, `drizzle.config.ts` and its output directory. Replaced by "Migration execution reads the database services" and the `database-migrations` capability.

**Migration**: Delete `drizzle.config.ts`; run `relkit db migrate create` and `relkit db migrate up`.

### Requirement: Starters install only selected requirements

**Reason**: Its only scenario keeps the Drizzle patch. Replaced by "Starters install only what was selected".

**Migration**: See the new requirement.

### Requirement: Current Drizzle compatibility repair remains unchanged

**Reason**: `@relkit/drizzle` and its dependency patch are removed; nothing needs the repair.

**Migration**: None. The patch, its pins and its registration are deleted from scaffolding and from generated manifests.
