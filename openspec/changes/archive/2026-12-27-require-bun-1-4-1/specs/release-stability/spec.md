## MODIFIED Requirements

### Requirement: Semantic versioning for Core

In 1.x, an incompatible change of a Core API SHALL ship only in a minor or major release, never in a patch.
From 2.0, it SHALL ship only in a major release. Its changelog entry SHALL be marked Breaking.

#### Scenario: Breaking change after 1.0

- **WHEN** a Core API changes incompatibly in 1.x
- **THEN** the change ships in a minor or major release, and the repository check refuses it as a patch

#### Scenario: Breaking change after 2.0

- **WHEN** a Core API changes incompatibly from 2.0 on
- **THEN** the change ships only in a new major version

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
