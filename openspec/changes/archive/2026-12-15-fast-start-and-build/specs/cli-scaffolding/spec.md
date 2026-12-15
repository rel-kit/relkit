# Spec Delta

## MODIFIED Requirements

### Requirement: Post-install development preparation

`relkit dev --prepare` SHALL check the project without opening a development listener or the
Inspector, SHALL store the check's result in the project's cache and SHALL NOT publish a server
generation or a relocatable snapshot. `--no-install` next steps SHALL list the install, check and dev
commands for the project's package manager in order, with local executable resolution and no implicit
package download.

#### Scenario: Installation was skipped

- **WHEN** the developer follows the printed post-install workflow in a generated project
- **THEN** each command succeeds, no server runs until `dev`, and the first `dev` start meets the
  development startup budget

#### Scenario: Source becomes invalid before preparation

- **WHEN** a project's source is invalid when `relkit dev --prepare` runs
- **THEN** preparation reports the errors with source locations and exits non-zero without starting a
  server

#### Scenario: A created project starts from its cache

- **WHEN** `create-relkit` has created and installed a project and the developer runs the dev command
- **THEN** the first start evaluates no application module

#### Scenario: The project is moved

- **WHEN** a prepared project's directory is moved or copied to another path and the dev command runs
- **THEN** the start succeeds, whether or not it can use the cache
