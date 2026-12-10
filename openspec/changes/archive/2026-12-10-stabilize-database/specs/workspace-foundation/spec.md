## ADDED Requirements

### Requirement: The MikroORM version follows a written policy

The dependency policy SHALL state that RelKit pins one exact MikroORM version in the workspace's one
definition and who moves it. Any MikroORM version, a major included, SHALL be allowed to move in any RelKit
release, and only after the database suites, the capability conformance and the contract tests pass on every
Tier 1 runtime and every Core database. The changelog of that release SHALL name both versions.

#### Scenario: A maintainer moves the pin

- **WHEN** a maintainer raises the MikroORM version
- **THEN** the change is made in the workspace's one definition, the suites pass on the three runtimes and the
  four databases, and the changelog names both versions

#### Scenario: MikroORM releases a major

- **WHEN** RelKit moves to it
- **THEN** the release changes no API of RelKit, and no application needs a source change
