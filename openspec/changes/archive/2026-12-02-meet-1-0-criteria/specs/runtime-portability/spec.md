## MODIFIED Requirements

### Requirement: Runtime CI matrix

CI SHALL run the HTTP suite on every Tier 1 runtime for each pull request, and the tests of every
Core feature a pull request changes on every Tier 1 runtime. A nightly run on `main` SHALL run the
tests of every Core feature on every Tier 1 runtime and SHALL open or update an issue when one
fails. Tier 2 SHALL run nightly once its deploy target ships.

#### Scenario: Node regression

- **WHEN** a change breaks the Node production server
- **THEN** the pull request's Node job fails before merge

#### Scenario: A pull request changes one feature

- **WHEN** a pull request changes the code of one Core feature
- **THEN** that feature's tests run on Bun, Node 22 and Node 24 before it can merge

#### Scenario: A pull request changes the engine

- **WHEN** a pull request changes the engine, the compiler or a runtime adapter
- **THEN** the tests of every Core feature run on the three runtimes

#### Scenario: A release without a green nightly run

- **WHEN** a release is started at a commit whose latest nightly run failed or does not exist
- **THEN** the release workflow refuses it and names the run

## ADDED Requirements

### Requirement: Every Core feature names its tests on each Tier 1 runtime

A table in the repository SHALL map each Core feature of the maturity table to the tests that
exercise it on Bun, on Node 22 and on Node 24. A runtime feature SHALL be exercised through an
application built and served on that runtime, a provider by its conformance suite on that runtime,
and a tool by running under that runtime. A repository check SHALL fail when a Core feature has no
test for a runtime.

#### Scenario: A feature moves to Core without Node tests

- **WHEN** a feature is marked Core in the maturity table and has no test listed for Node 22
- **THEN** the repository check fails and names the feature and the runtime

#### Scenario: A listed test is not run

- **WHEN** the table lists a test file that no workflow runs, or that does not exist
- **THEN** the repository check fails and names the file
