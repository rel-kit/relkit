# runtime-portability Specification

## Purpose

Defines which JavaScript runtimes RelKit applications and tools run on, what each runtime tier
supports, and how portability is verified.

## Requirements

### Requirement: Production server runs on Node

`relkit build` SHALL produce a production server that runs on Node LTS with the same HTTP behavior
as on Bun.

#### Scenario: Same HTTP suite on both runtimes

- **WHEN** the `api` template's production build runs on Bun and on Node LTS
- **THEN** the same HTTP test suite passes on both

### Requirement: CLI and creation run on Node

`create-relkit` and the RelKit CLI SHALL run on Node LTS without Bun installed, using the project's
package manager.

#### Scenario: Creation with npx

- **WHEN** a developer runs `npx create-relkit my-app` on a machine without Bun
- **THEN** the project is created with npm, and `npm run dev` starts the backend

### Requirement: Runtime-specific code behind adapters

Framework packages SHALL NOT call runtime-specific APIs outside runtime adapters. Serving, static
files, WebSocket upgrades, crypto and filesystem access SHALL go through the selected adapter.

#### Scenario: Bun-only call outside the adapter

- **WHEN** a framework package calls a `Bun.*` API outside the Bun adapter
- **THEN** the portability check fails and names the call site

### Requirement: Portable integrations

Core integrations SHALL work on every Tier 1 runtime. An integration that needs a runtime-specific
client SHALL declare its supported runtimes, and selecting it on another runtime SHALL fail at check
time with a coded diagnostic.

#### Scenario: Redis on Node

- **WHEN** an app that uses the Redis integration runs on Node
- **THEN** its cache, realtime and agent-state operations pass the same conformance tests as on Bun

### Requirement: Declared engines match support

Each package's `engines` field SHALL list every Tier 1 runtime that the package supports.

#### Scenario: Engines inspection

- **WHEN** the packed manifests are inspected
- **THEN** framework packages declare both Bun and Node engine ranges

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

### Requirement: Environment files on Node

Commands that run once and read application environment values (`db migrate`, `env check`, `env list`, `start`, `jobs`, `local`, `doctor`) SHALL read the same environment files on Node as on Bun, with values already present in the process environment taking precedence. `check` evaluates application code with an allow-listed environment on both runtimes and is not affected.

#### Scenario: Migration on Node with a dotenv file

- **WHEN** `relkit db migrate` runs on Node and `DATABASE_URL` is defined only in `.env`
- **THEN** the migration runs against that database

### Requirement: The Inspector starts from either runtime

The Inspector launcher SHALL start its interface on a real Node executable whether the launcher itself runs on Node, on Bun, or on Bun with `node` aliased to Bun, and SHALL fail with a coded message naming the missing Node executable when none is found.

#### Scenario: Launch through npm

- **WHEN** `npm run inspector` runs with no Bun installed
- **THEN** the Inspector reports that it is listening

#### Scenario: Launch with node aliased to Bun

- **WHEN** the launcher runs under Bun with `node` on `PATH` resolving to Bun
- **THEN** the interface process runs on a real Node, or the launcher fails with the coded message

### Requirement: Grandfathered runtime calls cannot hide in packages that declare Node

A package whose engines declare Node SHALL NOT have Bun call sites on the portability allow-list unless each entry names a reason and a runtime guard.

#### Scenario: A Node-declaring package keeps a Bun call on the allow-list

- **WHEN** the engines check runs
- **THEN** it fails and names the package and the call site

### Requirement: Runtime-only modules are diagnosed at the import

When application code imports a module that exists only on another runtime, `relkit check` SHALL report a coded diagnostic at the import statement that names the runtime needed and the alternatives.

#### Scenario: Bun-only driver evaluated on Node

- **WHEN** a service file imports a Bun-only database driver and `relkit check` runs on Node
- **THEN** one diagnostic points at that import line and says the module needs Bun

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

### Requirement: Supported runtimes

RelKit SHALL support every Core feature on Tier 1 runtimes (Bun, and Node LTS 22 and 24) and SHALL label
other runtimes Labs until they pass the runtime tests.

#### Scenario: Unsupported runtime is requested

- **WHEN** `relkit build` receives a runtime other than `bun` or `node`
- **THEN** it fails with a usage error that names both

### Requirement: Lowest supported Bun

RelKit SHALL support Bun 1.4.1 and later, and CI SHALL test the lowest supported version. On an older Bun an
application's server SHALL refuse to start with `RELKIT_BUN_VERSION_UNSUPPORTED`, naming the running version
and the version it needs.

#### Scenario: Start on an older Bun

- **WHEN** an application starts on Bun 1.3.10
- **THEN** it does not listen, and the error names Bun 1.3.10, Bun 1.4.1 and `bun upgrade`

#### Scenario: Doctor on an older Bun

- **WHEN** `relkit doctor` runs on Bun 1.3.10
- **THEN** it reports the Bun version as unsupported and does not report free ports as taken
