# runtime-portability Delta

## ADDED Requirements

### Requirement: Supported runtimes

RelKit SHALL support every Core feature on Tier 1 runtimes (Bun, and Node LTS 22 and 24) and SHALL label
other runtimes Labs until they pass the runtime tests.

#### Scenario: Unsupported runtime is requested

- **WHEN** `relkit build` receives a runtime other than `bun` or `node`
- **THEN** it fails with a usage error that names both

## MODIFIED Requirements

### Requirement: Runtime CI matrix

CI SHALL run the HTTP suite on every Tier 1 runtime for each run on `main` and for each pull request
whose paths can affect it, and the tests of every Core feature a pull request changes on every Tier 1
runtime. A path that the CI selection does not name SHALL count as affecting every job, and only a run
of every job SHALL verify a release. A nightly run on `main` SHALL run the
tests of every Core feature on every Tier 1 runtime, the image test included, and SHALL open or update an
issue when one fails.

#### Scenario: Node regression

- **WHEN** a change breaks the Node production server
- **THEN** the pull request's Node job fails before merge

#### Scenario: A pull request changes only guidance

- **WHEN** a pull request changes only files that no left-out job reads, such as `AGENTS.md`
- **THEN** its CI leaves those jobs out, and its merge can release only after the full run on `main`
  succeeds

#### Scenario: A pull request changes one feature

- **WHEN** a pull request changes the code of one Core feature
- **THEN** that feature's tests run on Bun, Node 22 and Node 24 before it can merge

#### Scenario: A pull request changes the engine

- **WHEN** a pull request changes the engine, the compiler or a runtime adapter
- **THEN** the tests of every Core feature run on the three runtimes

#### Scenario: A failed nightly run

- **WHEN** the nightly run fails
- **THEN** an issue reports it, and a release of a commit whose CI ran every job is not blocked

## REMOVED Requirements

### Requirement: Workers HTTP target

**Reason**: No deploy target uses it.

**Migration**: Build for Bun or Node.

### Requirement: Runtime tiers

**Reason**: Replaced by "Supported runtimes".

**Migration**: See the new requirement.
