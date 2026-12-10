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

### Requirement: Feature freeze until 1.0

Until Core reaches 1.0, no new feature area — descriptor kind, provider family or integration — SHALL
be added unless an approved OpenSpec change lists it. Bug fixes and hardening SHALL remain allowed in
Core and Labs.

#### Scenario: New provider family is proposed

- **WHEN** a pull request adds a provider family that no approved change lists
- **THEN** review rejects it until an OpenSpec change approves it

### Requirement: Semantic versioning for Core

From 1.0, Core APIs SHALL follow semantic versioning: incompatible changes SHALL ship only in major
releases.

#### Scenario: Breaking change after 1.0

- **WHEN** a Core API changes incompatibly after 1.0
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

From 1.0, every breaking change SHALL ship with an automated migration run by `relkit migrate` and a migration
note in the changelog. Changes the migration cannot apply SHALL be reported with file and line. Before
1.0, a breaking change SHALL ship with a changelog entry that shows the new form, and the release check SHALL
require that entry instead of a migration rule.

#### Scenario: Developer upgrades

- **WHEN** a developer runs `relkit migrate` after upgrading
- **THEN** supported changes are applied, the rest are listed with file and line, and `relkit check`
  passes on the migrated repository examples

#### Scenario: Breaking change before 1.0

- **WHEN** a breaking changeset before 1.0 has a changelog entry that shows the old and the new form
- **THEN** the release check passes without a `relkit migrate` rule or a migration guide section

### Requirement: Breaking releases before 1.0

The `relkit` rename and the breaking API changes of the plan that led to `0.9.0` SHALL have shipped together
in `0.9.0`, preceded by a beta, with one migration and one migration guide. Before 1.0, a later minor release
MAY break Core when an approved OpenSpec change lists each break. Such a release SHALL ship with the changelog
entry that "Migrations for breaking changes" requires, and SHALL need no migration rule, guide or beta.

#### Scenario: Beta precedes the release

- **WHEN** the `0.9.0` breaking release was prepared
- **THEN** a beta was published first, and every repository example and template was migrated by
  `relkit migrate` before the final release

#### Scenario: A later breaking release before 1.0

- **WHEN** a minor release before 1.0 removes a Core API that an approved change lists
- **THEN** its changelog shows the old and the new form, the repository samples are rewritten by hand in the
  same release, and no `relkit migrate` rule is written

### Requirement: Published 1.0 criteria

The docs SHALL publish a versioning and upgrades page with the stability policy, the 1.0 criteria and
a 1.0 target date. For each criterion the page SHALL show its current value, the host and date of the
measurement, and whether it is met, generated from the reports CI and the reference machine produce.

#### Scenario: Developer evaluates stability

- **WHEN** a developer opens the versioning page
- **THEN** it states what semver covers, the deprecation window, how migrations work, the 1.0
  criteria and the target date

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
