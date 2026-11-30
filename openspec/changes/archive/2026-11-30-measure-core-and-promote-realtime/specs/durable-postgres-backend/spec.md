## MODIFIED Requirements

### Requirement: Conformance

The Postgres backend SHALL pass the shared jobs and events conformance suites and their
fault-injection tests. The conformance suites and the test of one run per schedule occurrence SHALL
pass on Bun, Node 22 and Node 24.

#### Scenario: Conformance run

- **WHEN** the conformance suites run against the Postgres backend
- **THEN** every case passes

#### Scenario: Conformance on each runtime

- **WHEN** the runtime matrix runs in CI
- **THEN** the Postgres conformance suites pass on the Bun leg and on both Node legs

## ADDED Requirements

### Requirement: The Postgres backend is Core

`@relkit/postgres` SHALL be Core. Its public entries SHALL export what an application configures and
what its generated server and migrations use, and nothing else.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** `@relkit/postgres` declares `core`, none of its source files carries `@experimental`, and
  its guide carries no Labs badge
