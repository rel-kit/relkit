## ADDED Requirements

### Requirement: Upstream ranges of Core integrations follow a written policy

The dependency policy SHALL state, for every upstream package a Core integration declares a supported
range for, how the range is chosen and when a bound moves. Raising the lower bound within an upstream
major and adding an upstream major SHALL be allowed in a minor release. Dropping an upstream major
SHALL follow the deprecation window. The supported ranges SHALL have one definition in the workspace.

#### Scenario: A maintainer raises a lower bound

- **WHEN** a maintainer raises the lowest supported version of an upstream package
- **THEN** the change is made in the workspace's one definition, release synchronization updates the
  package's declared range, and the changelog names the package and both versions

#### Scenario: A range is declared in two places

- **WHEN** a package's declared range differs from the workspace definition
- **THEN** release synchronization rewrites it and the repository check fails until it is committed
