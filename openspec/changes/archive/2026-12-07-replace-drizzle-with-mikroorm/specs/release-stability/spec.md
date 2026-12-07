# release-stability Delta

## MODIFIED Requirements

### Requirement: Core tier assignment

Core SHALL include functions, services, routes, schemas, env and config, events, jobs and schedules
with the Postgres backend, cache, buckets, the database module (`relkit/database`) on SQLite, Postgres, MySQL
and MongoDB with vector search on Postgres and MongoDB, Better Auth, built-in telemetry, the typed client,
testing, the CLI, the Inspector, `relkit mcp`, agent declarations and tools, Bun and Node LTS, and the Docker
image that `relkit docker` builds. `relkit/database/advanced`, read replicas, views, entity filters, entity
hooks and the audit trail SHALL be Labs. Every other feature SHALL start in Labs. The maturity table SHALL be
the source of each feature's tier.

#### Scenario: Maturity table is published

- **WHEN** the docs site is built
- **THEN** a maturity page lists every feature with the tier the maturity table gives it

#### Scenario: The database module replaces Drizzle in the table

- **WHEN** the maturity table is read after `@relkit/drizzle` is removed
- **THEN** it lists the database module on SQLite, Postgres, MySQL and MongoDB, and vector search, as Core,
  `relkit/database/advanced`, read replicas, views, filters, hooks and the audit trail as Labs, and no Drizzle
  row
