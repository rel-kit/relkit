# acceptance-verification Delta

## ADDED Requirements

### Requirement: The database replacement has layered evidence

Verification of the database module SHALL cover its runtime behaviour on every Tier 1 runtime, its types on
TypeScript 5.9 and 7, its telemetry, its migrations, Better Auth, and the three repository samples with their
data and applied history unchanged. It SHALL need no cloud credential and no paid call.

#### Scenario: Runtime and type suites

- **WHEN** the `examples/data-model` tests run on Bun, Node 22 and Node 24, on SQLite, Postgres, MySQL and MongoDB, and the
  type tests for relations, added and replaced methods of `extend`, and the `connection` name run on TypeScript 5.9 and 7
- **THEN** all pass

#### Scenario: Telemetry and migrations

- **WHEN** the synthetic-secret test, the existing Inspector database-call tests and the migration tests run
- **THEN** the secret reaches no record, the Inspector tests pass unchanged, and a schema that Drizzle created
  is adopted without a change

#### Scenario: Better Auth

- **WHEN** sign-up, sign-in and session run with the organization plugin
- **THEN** each works on Bun and on Node

#### Scenario: A sample is converted

- **WHEN** a repository sample is rewritten to entities and its database is adopted
- **THEN** its rows and its applied log are unchanged, `relkit db migrate status --check` passes, and
  `relkit check`, the type check and a fresh `relkit dev --prepare` pass

#### Scenario: The removal is complete

- **WHEN** the repository is searched after the removal
- **THEN** no package, template, skill, script or docs page mentions Drizzle outside the historical records:
  `CHANGELOG.md`, `RELEASE_NOTES.md`, `docs/records`, `docs/reviews`, `docs/evidence`, `docs/briefs`,
  `docs/superpowers`, the evidence under `tests/jobs` and `tests/agent-evals`, and archived specs

### Requirement: Every Core database runs in CI and every night

CI SHALL run the tests of each Core database and of vector search on Bun, Node 22 and Node 24, on pull
requests whose paths need them and every night. It SHALL use images pinned by digest: Postgres with pgvector,
MySQL 8.4, a MongoDB single-node replica set, and MongoDB with `mongot`. The CI scope table and the maturity
scripts SHALL name these jobs and tests.

#### Scenario: A change to the MySQL package

- **WHEN** a pull request changes `integrations/packages/mysql/`
- **THEN** CI runs the MySQL job and the jobs its scope row names

#### Scenario: The nightly run

- **WHEN** the nightly workflow runs
- **THEN** the SQLite, Postgres, MySQL, MongoDB and vector suites pass on Bun, Node 22 and Node 24

#### Scenario: A Core database has no nightly test

- **WHEN** the maturity coverage check runs and a Core database lacks a test on one Tier 1 runtime
- **THEN** the check fails and names the database and the runtime

## MODIFIED Requirements

### Requirement: Domain-first services have layered release evidence

Release verification SHALL cover service identity and typing, flat and grouped domain discovery and boundaries, graph/manifest contracts, database and Better Auth lifecycle, route protection order, Inspector presentation, generated templates, canonical examples, documentation, and migration diagnostics without cloud credentials or paid calls. Previously valid flat applications SHALL remain passing compatibility fixtures; removed layer-first and removed authoring patterns SHALL remain rejection fixtures.

#### Scenario: Breaking release is verified

- **WHEN** focused and full repository verification run against migrated source and legacy fixtures
- **THEN** valid flat and grouped domain applications pass, removed legacy patterns fail with actionable diagnostics, runtime resources drain safely, and generated artifacts contain no live values or secrets

### Requirement: Specialized package migration has complete source and reviewer coverage

Acceptance of the specialized package migration SHALL account for every authored TypeScript file beneath `packages/better-auth` and `packages/providers-standard`, and beneath the database module of `packages/relkit`, including root tests, configuration, and hidden or ignored authored files. Generated output, dependencies, binaries, and vendor code SHALL be explicitly excluded. Every implementation phase SHALL end with independent review of every changed TypeScript file, including added, moved, and supporting files outside the primary package roots, against the use-effect contract and public compatibility requirements. Findings SHALL be resolved and affected checks rerun before phase acceptance.

#### Scenario: A file needs no runtime migration

- **WHEN** an inventoried file is a pure helper, React integration, type-only companion, or empty compatibility entrypoint
- **THEN** acceptance records its reviewed disposition and does not manufacture unrelated services or runtime features solely to change that file

#### Scenario: Review covers the actual final diff

- **WHEN** a phase is ready for acceptance
- **THEN** an independent reviewer reads each changed TypeScript file through EOF, checks applicable lifecycle/concurrency/error/observability/schema/documentation behavior, and rechecks files changed to address findings

### Requirement: Migration and development failure paths are demonstrated

Acceptance SHALL prove nonmutating previews, safe resolvable rewrites, unresolved-path reporting, destination/dirty-file/concurrent-edit conflicts, non-Git behavior, staged validation, injected publication/validation failures, restoration, receipt rollback, and no-op reruns. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

It SHALL include tooling paths, tests, entity files and database migration folders, seed/migration scripts, code-generation configuration, and documentation references. Watch/cache evidence SHALL cover moves, boundary changes, helper/config/environment edits, stale snapshots, last-known-good behavior, and preserved state/journals/observability.

#### Scenario: Migration fails after publication begins

- **WHEN** a failure is injected after the first owned source edit
- **THEN** recorded before/after evidence proves restoration of touched bytes and modes, preservation of unrelated files and persistent resources, and an actionable recovery record if automatic restoration cannot finish

#### Scenario: Incremental and clean builds are compared

- **WHEN** each relevant layout or imported support-file mutation is processed by watch and clean compilation
- **THEN** outputs and diagnostics agree for the same final source state and invalid candidates never replace the serving generation

### Requirement: Existing readiness and state guarantees survive isolation
The active release-readiness functional/performance distinction, existing creation certification, durable semantics, state/history and explicitly selected frontend behavior SHALL remain intact. Dependency reduction SHALL NOT waive affected functional tests or rewrite historical evidence.

#### Scenario: Functional readiness passes but performance misses
- **WHEN** a measured start satisfies functional requirements but fails existing strict one-second performance certification
- **THEN** reports preserve both outcomes independently without inventing new timing thresholds or hiding the failed sample
