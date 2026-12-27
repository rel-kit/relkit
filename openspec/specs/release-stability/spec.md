# release-stability Specification

## Purpose

Defines what RelKit promises about stability: which features are Core or Labs, how versions,
deprecations and migrations work, and what 1.0 means.

## Requirements

### Requirement: Maturity tiers

Every public API, integration, runtime and deploy target SHALL be labelled Core or Labs. Core SHALL
be covered by the stability policy and tested on every Tier 1 runtime; Labs SHALL carry no
compatibility promise.

#### Scenario: Labs API is used

- **WHEN** a developer hovers a Labs API in an editor or opens its docs page
- **THEN** the TSDoc `@experimental` tag and the docs "Labs" badge both state that it can change in
  any release

### Requirement: Tier consistency is checked

Each package's maturity metadata, its TSDoc tags and its docs badges SHALL agree, and a repository
check SHALL fail when they disagree.

#### Scenario: Labs API lacks its tag

- **WHEN** a Labs export has no `@experimental` tag
- **THEN** the maturity check fails and names the export

### Requirement: Semantic versioning for Core

In 1.x, an incompatible change of a Core API SHALL ship only in a minor or major release, never in a patch.
From 2.0, it SHALL ship only in a major release. Its changelog entry SHALL be marked Breaking.

#### Scenario: Breaking change after 1.0

- **WHEN** a Core API changes incompatibly in 1.x
- **THEN** the change ships in a minor or major release, and the repository check refuses it as a patch

#### Scenario: Breaking change after 2.0

- **WHEN** a Core API changes incompatibly from 2.0 on
- **THEN** the change ships only in a new major version

### Requirement: Deprecation window

From 1.0, a deprecated Core API SHALL keep working, with a coded deprecation warning that names its
replacement, for at least one minor release before removal. Before 1.0, an API MAY be removed without a
warning period.

#### Scenario: Deprecated API is called

- **WHEN** an application uses a deprecated Core API
- **THEN** it works, and `relkit check` reports a deprecation warning with the replacement and a docs
  link

#### Scenario: Removal before 1.0

- **WHEN** a Core API is removed before 1.0
- **THEN** its use is an error that names the replacement, and no warning period is required

### Requirement: Migrations for breaking changes

From 1.0, every breaking change SHALL link its section of an upgrade guide from the changelog. When
application code has to change, it SHALL also ship with an automated migration run by `relkit migrate`, and
changes the migration cannot apply SHALL be reported with file and line. When there is no code to rewrite,
such as a newer runtime version, the changelog entry SHALL say so, and no migration rule is required. Before
1.0, a breaking change SHALL ship with a changelog entry that shows the new form, and the release check SHALL
require that entry instead of a migration rule.

#### Scenario: Developer upgrades

- **WHEN** a developer runs `relkit migrate` after upgrading
- **THEN** supported changes are applied, the rest are listed with file and line, and `relkit check`
  passes on the migrated repository examples

#### Scenario: Breaking change with no code to rewrite

- **WHEN** a breaking changeset says `No code changes` and links an existing upgrade guide section
- **THEN** the release check passes without a `relkit migrate` rule

#### Scenario: Breaking change before 1.0

- **WHEN** a breaking changeset before 1.0 has a changelog entry that shows the old and the new form
- **THEN** the release check passes without a `relkit migrate` rule or a migration guide section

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

### Requirement: Promotion to Core

A Labs feature SHALL move to Core only when it is tested on every Tier 1 runtime and has a docs guide.

#### Scenario: A Labs feature is promoted

- **WHEN** a Labs feature meets the bar for Core
- **THEN** it moves to Core in one pull request that changes the maturity table, the package's
  maturity field, its `@experimental` tags and its docs badges

### Requirement: The image test is a 1.0 criterion

The 1.0 criteria SHALL include that a generated app's image runs jobs, events and schedules on Postgres on
Bun and on Node, measured by the release-readiness run, and SHALL NOT depend on a hosting provider.

#### Scenario: Criterion is shown

- **WHEN** the criteria table is generated
- **THEN** it shows the image test's result and no Railway criterion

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

- **WHEN** the maturity table is read after `0.14.0`
- **THEN** it lists read replicas, views, filters, and hooks with the audit trail as Core, and no export of
  `relkit/database` carries the `@experimental` tag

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
- **THEN** the release check requires its upgrade guide link, and its `relkit migrate` rule unless it says `No code changes`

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

### Requirement: Authoring forms deprecated in 1.x stay for the major

An authoring form that a 1.x release deprecates in favour of a name-based form SHALL keep working, with
its coded warning, in every later 1.x release, and SHALL be removed only in a major release. A release
SHALL NOT turn such a warning into an error by default.

#### Scenario: A later minor

- **WHEN** an application written for 1.2 is upgraded to any later 1.x without edits
- **THEN** it type-checks, `relkit check` exits zero, and it runs as before

#### Scenario: The stored identities of an unchanged application

- **WHEN** that application is checked before and after the upgrade
- **THEN** its stored IDs, route IDs, client paths, job names and durable IDs, error codes and OpenAPI
  document are the same

#### Scenario: Deprecations are counted

- **WHEN** `relkit check` runs on that application
- **THEN** each deprecated form is reported once per place it is used, with its code, replacement and a
  link to its section of the upgrade guide
