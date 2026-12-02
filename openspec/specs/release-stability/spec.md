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

### Requirement: Initial tier assignment

Core SHALL include functions, services, routes, schemas, env and config, events, jobs and schedules
with local and Postgres backends, cache, buckets, Drizzle, Better Auth, built-in telemetry, the
typed client, testing, the CLI, the Inspector, `relkit mcp`, agent declarations and tools, Bun and
Node LTS, and the Docker and Railway deploys. Every other feature SHALL start in Labs. A Labs feature
SHALL move to Core only when it is tested on every Tier 1 runtime and has a docs guide. A deploy
target SHALL move to Core only when its newcomer deploy test also passes in CI and the runtime and
packages it deploys are Core. The maturity table SHALL be the source of each feature's tier.

#### Scenario: Maturity table is published

- **WHEN** the docs site is built
- **THEN** a maturity page lists every feature with the tier the maturity table gives it

#### Scenario: A Labs feature is promoted

- **WHEN** a Labs feature meets the bar for Core
- **THEN** it moves to Core in one pull request that changes the maturity table, the package's
  maturity field, its `@experimental` tags and its docs badges

#### Scenario: A Labs target is promoted

- **WHEN** a Labs deploy target passes its newcomer deploy test in CI and the runtime and packages
  it deploys are Core
- **THEN** it moves to Core through an update to the maturity table

#### Scenario: A target that deploys a Labs runtime

- **WHEN** a deploy target passes its newcomer deploy test while the runtime it deploys is Labs
- **THEN** the target stays Labs and its docs page says what it waits for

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

A deprecated Core API SHALL keep working, with a coded deprecation warning that names its
replacement, for at least one minor release before removal.

#### Scenario: Deprecated API is called

- **WHEN** an application uses a deprecated Core API
- **THEN** it works, and `relkit check` reports a deprecation warning with the replacement and a docs
  link

### Requirement: Migrations for breaking changes

Every breaking change SHALL ship with an automated migration run by `relkit migrate` and a migration
note in the changelog. Changes the migration cannot apply SHALL be reported with file and line.

#### Scenario: Developer upgrades

- **WHEN** a developer runs `relkit migrate` after upgrading
- **THEN** supported changes are applied, the rest are listed with file and line, and `relkit check`
  passes on the migrated repository examples

### Requirement: One pre-1.0 breaking release

The `relkit` rename and every breaking API change in this plan SHALL ship together in one release,
preceded by a beta, with one migration and one migration guide. Additive changes SHALL be free to
ship before or after it.

#### Scenario: Beta precedes the release

- **WHEN** the breaking release is prepared
- **THEN** a beta is published first, and every repository example and template is migrated by
  `relkit migrate` before the final release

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
