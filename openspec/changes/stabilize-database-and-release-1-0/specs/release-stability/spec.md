## MODIFIED Requirements

### Requirement: Core tier assignment

Core SHALL include functions, services, routes, schemas, env and config, events, jobs and schedules
with the Postgres backend, cache, buckets, the database module (`relkit/database`) on SQLite, Postgres, MySQL
and MongoDB with vector search on Postgres and MongoDB, read replicas, views,
entity filters, entity hooks and the audit trail, Better Auth, built-in telemetry, the typed client, testing, the CLI, the Inspector,
`relkit mcp`, agent declarations and tools, Bun and Node LTS, and the Docker image that `relkit docker` builds.
Every other feature SHALL start in Labs. The maturity table SHALL be
the source of each feature's tier.

#### Scenario: Maturity table is published

- **WHEN** the docs site is built
- **THEN** a maturity page lists every feature with the tier the maturity table gives it

#### Scenario: The database module replaces Drizzle in the table

- **WHEN** the maturity table is read after `@relkit/drizzle` is removed
- **THEN** it lists the database module on SQLite, Postgres, MySQL and MongoDB, and vector search, as Core,
  and no Drizzle row

#### Scenario: The database capabilities are Core

- **WHEN** the maturity table is read at 1.0
- **THEN** it lists read replicas, views, filters, and hooks with the audit trail as Core, and no export of
  `relkit/database` carries the `@experimental` tag

### Requirement: Published 1.0 criteria

The docs SHALL publish a versioning and upgrades page with the stability policy and the 1.0 criteria. The page
SHALL state the date `1.0.0` was released. For each criterion
the page SHALL show its current value, the host and date of the measurement, and whether it is met, generated
from the reports CI and the reference machine produce.

#### Scenario: Developer evaluates stability

- **WHEN** a developer opens the versioning page
- **THEN** it states what semver covers, the deprecation window, how migrations work, the 1.0
  criteria and when 1.0 was released

#### Scenario: A criterion is not met

- **WHEN** the latest report shows a criterion over its limit
- **THEN** the versioning page shows the criterion as not met, with the measured value and the host

#### Scenario: A criterion has no measurement

- **WHEN** no report holds a value for a criterion
- **THEN** the page shows "no data" for it and names the job that measures it

## REMOVED Requirements

### Requirement: Feature freeze until 1.0

**Reason**: Core reaches 1.0 with this change, so the freeze ends.

**Migration**: A new feature area starts in Labs, as "Core tier assignment" requires, and moves to Core by
"Promotion to Core".

### Requirement: Breaking releases before 1.0

**Reason**: Core is at 1.0, so no release is "before 1.0". The rule described `0.9.0` and the minor releases
up to `0.14.0`.

**Migration**: Every breaking change follows "Semantic versioning for Core", "Deprecation window" and
"Migrations for breaking changes".

## ADDED Requirements

### Requirement: The 1.0 release has a gate

The gate of `1.0.0` SHALL be checked on a candidate commit before the major changeset reaches `main`, because
the version pull request merges and publishes by itself. At the candidate every published criterion SHALL be
met, the Core nightly and the creation canary SHALL have passed, the reference machine SHALL have produced a
valid measurement that holds the reload and memory budgets, and the launch checklist SHALL pass in strict
mode.

#### Scenario: A criterion is not met at the release commit

- **WHEN** the criteria table shows a criterion not met or without data
- **THEN** `1.0.0` is not published

#### Scenario: The release check from 1.0

- **WHEN** a breaking changeset is added after the version is `1.0.0`
- **THEN** the release check requires its migration guide link and its `relkit migrate` rule

### Requirement: The gate record is checked

A gate record SHALL be committed with the candidate's commit, the links of the gate's runs, the measurement
report and a hash of the source files of every published package. The repository check SHALL refuse a major
changeset when the record is missing or its hash differs from those files at the head.

#### Scenario: Package code changes after the gate passed

- **WHEN** a commit changes a source file of a published package after the gate record was written
- **THEN** the repository check fails and names the record, and the version pull request cannot merge

#### Scenario: A major changeset without a gate record

- **WHEN** a pull request adds a major changeset and no gate record
- **THEN** the repository check fails
