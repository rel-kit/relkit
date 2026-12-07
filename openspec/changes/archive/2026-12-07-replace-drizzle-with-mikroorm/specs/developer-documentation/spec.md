# developer-documentation Delta

## ADDED Requirements

### Requirement: Database documentation teaches one module

The docs SHALL teach entities, the database service, queries, transactions, migrations, auth entities,
telemetry and testing from `relkit/database` only. The query page SHALL list RelKit's method names and SHALL
say that the contents of `where`, `orderBy` and `populate` are MikroORM's formats. Each Labs capability SHALL
have a guide before it moves to Core.

#### Scenario: A reader deploys

- **WHEN** a reader follows the deployment page
- **THEN** it says that writes of one invocation commit together, and to run `relkit db migrate up` from the
  image's build stage before the new image takes traffic

#### Scenario: A reader looks up a filter

- **WHEN** a reader opens the query page to find how to write `in` or `or`
- **THEN** the page shows one example and links MikroORM's filter reference

#### Scenario: A reader upgrades

- **WHEN** a reader opens the changelog entry of the release
- **THEN** it shows each removed Drizzle form beside its replacement, and the change in commit behaviour

#### Scenario: Removed names

- **WHEN** the docs are built after the removal
- **THEN** no page outside the changelog mentions Drizzle or drizzle-kit

### Requirement: Template skills teach the database module

The agent skill references shipped with templates SHALL describe entities, `defineDatabase`, the repository
methods, the migration commands and the test database, and SHALL NOT describe the Drizzle API.

#### Scenario: Agent adds a table

- **WHEN** a coding agent reads the template skill to add a table
- **THEN** it finds `defineEntity`, how to register it, and `relkit db migrate create` followed by
  `relkit db migrate up`

### Requirement: Skills teach the module's behaviour

The template skill, its references and the canonical application skill SHALL teach the single `extend`,
`Entity.schema`, `database.query`, pagination with `page` and `perPage`, and vector search. They SHALL say that
writes of one invocation commit together, that publishes follow the commit, and that a migration runs before
the server is ready. No skill file SHALL mention Drizzle.

#### Scenario: Agent adds a paged list

- **WHEN** a coding agent reads the template skill to add a paged list endpoint
- **THEN** it finds `page` and `perPage` on `findMany` and `Entity.schema.page`, and adds no client code for
  paging

#### Scenario: Agent publishes after a write

- **WHEN** a coding agent reads the template skill to write a row and publish an event
- **THEN** it learns that both follow one commit and that no `transaction` wrapper is needed

#### Scenario: Skill files after the removal

- **WHEN** the template and canonical skill files are searched after the removal
- **THEN** none mentions Drizzle, and the five templates ship identical skill files

## MODIFIED Requirements

### Requirement: Distribution guidance follows authoritative producers
Affected source documentation, command metadata, examples, canonical skills and template copies SHALL agree with shared requirement metadata and package versions. API/CLI references and copied output SHALL regenerate through existing producers. Existing data and selected frontend examples SHALL remain intact.

#### Scenario: Regeneration runs after package ownership changes
- **WHEN** documentation, scaffold and release producers regenerate
- **THEN** outputs retain optional-peer metadata and selected imports, no umbrella dependency is restored and registered packages participate in normal checks without exemptions
