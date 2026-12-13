# Spec Delta

## ADDED Requirements

### Requirement: Agent adapters import one subpath

The `relkit` package SHALL export `relkit/agents/adapter`, holding everything an agent integration needs
from the agents area, and no path of it SHALL contain an `internal` segment. The earlier per-file
`relkit/agents/<file>` paths that only integrations use SHALL re-export from it, SHALL be marked
deprecated, and SHALL stay in the export map for the rest of the major.

#### Scenario: An integration is built

- **WHEN** the LangChain and AI SDK integrations are built
- **THEN** each imports from `relkit/agents/adapter` and from no deprecated agents path

#### Scenario: An older integration version

- **WHEN** an integration published before this change runs against the new `relkit`
- **THEN** every path it imports resolves and behaves as before

#### Scenario: A path nothing imports

- **WHEN** an export path is imported by no generated code, no RelKit package, no integration, no
  template and no documentation page
- **THEN** it is marked deprecated in the export map's notes and listed in the upgrade guide, and it is
  not removed
