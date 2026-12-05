# acceptance-verification Delta

## MODIFIED Requirements

### Requirement: Every supported creation combination passes every measured start

Release readiness SHALL measure every valid runtime-affecting combination on every Tier 1 runtime with
20 fresh-installed starts and 20 unchanged restarts, requiring exact complete responses, clean
shutdown and the 30-second terminal deadline. A template that ships a `compose.yaml` SHALL have its
services started with `docker compose up -d --wait` from that file before its first start, and
stopped with their volumes after its last; the service start SHALL NOT count toward the measured
start. Reports SHALL keep every attempt, the host, identities, median, p95 and maximum. One-second
performance results SHALL be reported separately and SHALL NOT alone block readiness. Results SHALL
set which combinations creation reports as tested.

#### Scenario: One combination has a slow run

- **WHEN** one required run is at or above 1,000 ms despite a passing median or p95
- **THEN** strict performance certification fails and the slow attempt remains recorded; release
  readiness passes only if all functional requirements pass

#### Scenario: A template with services is measured

- **WHEN** the `agent`, `fullstack` or `tasks` template is measured
- **THEN** the creation check starts the services of the template's `compose.yaml` first, and the
  project starts with the connection values that file's services serve

#### Scenario: Default combination fails

- **WHEN** default minimal creation lacks current passing evidence on any Tier 1 runtime
- **THEN** the release is blocked and another template cannot replace the default acceptance gate

#### Scenario: An offered combination is unmeasured

- **WHEN** a valid combination has no current evidence
- **THEN** creation offers it with an untested warning and release readiness lists it as unmeasured

#### Scenario: Tool or template identity changes

- **WHEN** relevant tool, runtime, package, template, configuration, or protocol identity changes
  after measurement
- **THEN** affected evidence is stale and creation reports the combination as untested until it is
  measured again

### Requirement: Plan verification matrices join release readiness

Release readiness SHALL include the Tier 1 runtime matrix, the TypeScript 5.9 and 7 matrix, the
development-loop benchmarks, the image test, and the agent
evaluations.

#### Scenario: A matrix job fails

- **WHEN** any of those jobs fails for a release candidate
- **THEN** release readiness fails and names the job

### Requirement: Provider runtime and documentation evidence is complete

Verification SHALL cover event and job runtime registration and lifecycle on Postgres, use the connected Redis and S3 conformance suites and the test fakes of `@relkit/testing`, and regenerate and test CLI, onboarding, add-command, database/auth, and development services documentation without cloud cost.

#### Scenario: Repository verification runs locally

- **WHEN** the change is prepared for release without cloud authorization
- **THEN** CLI, compiler, test-fake, generator, integration, docs, typecheck, guardrail, and full local verification suites pass

### Requirement: Provider architecture has layered cohort evidence

Acceptance SHALL combine type tests, protocol and normalization unit tests, compiler determinism and stale-artifact tests, runtime lifecycle and explicit-replacement tests, generated-project smoke tests, integration package packing, the image test, Inspector tests, and full repository verification.

#### Scenario: Contract cohort is partially stale

- **WHEN** graph, manifest, runtime-integration plan, or override generation does not match the expected fingerprint
- **THEN** the relevant build, runtime, supervisor and Inspector tests prove rejection before activation or mutation

### Requirement: Native semantics and fault matrix gate release

Every advertised native capability SHALL reference passing pinned native and restart/failure evidence. This change's F01–F28 matrix, complete type/schema/naming/provider fixtures and deterministic controller/property cases SHALL be executable for the in-scope Inngest local path. Trigger native/Docker evidence and Pulumi, AWS, and managed-cloud evidence are explicitly deferred from this change's completion gate; those modes MUST remain labeled not-tested and MUST NOT be advertised as passed. Mocks alone SHALL not certify durability, retries, sleep, concurrency, cleanup, scheduling or version routing. Coverage SHALL target at least 90 percent of new validation/binding/watch branches with mutation checks for tenant guards, abort cleanup, stale epochs, duration conversion and retry multiplication.

The RG01–RG13 review regressions in design §18.9 SHALL also have evidence in their designated suites. Native semantics SHALL use real native fixtures; whole-application discovery/uniqueness SHALL use compiler fixtures rather than isolated TypeScript assertions.

#### Scenario: A supported feature has no evidence

- **WHEN** a capability report marks native or adapter support without a passing applicable fixture
- **THEN** release validation fails

#### Scenario: Crash fixture is mocked

- **WHEN** sleep recovery is tested only by throwing a JavaScript exception
- **THEN** native certification remains incomplete until the required process/container failure test passes

#### Scenario: Review gap has no executable evidence

- **WHEN** a completed checklist claims a review regression is covered only by planning prose or the wrong test layer
- **THEN** the completion audit remains incomplete until the designated behavior is exercised

### Requirement: Release distinguishes core readiness from full provider completion

Core readiness SHALL require task/job APIs, deterministic binding, Inngest account-free durable tasks plus native scheduling, typed secure clients, bounded Inspector, migration/docs/scaffold and relevant restart/security/package tests. Trigger and Pulumi/AWS/managed-cloud evidence are deferred by explicit scope decision rather than treated as passed. Unavailable or deferred modes SHALL mean not tested, not passed; billable acceptance SHALL require isolated explicitly authorized credentials and budget.

#### Scenario: Deferred adapter evidence is absent

- **WHEN** Trigger evidence is absent from this change's explicitly deferred scope
- **THEN** the evidence report keeps Trigger not-tested and does not block the Inngest completion gate or advertise Trigger support

#### Scenario: Hosted credentials absent

- **WHEN** local tests pass without managed-provider credentials
- **THEN** hosted support stays unverified and no billable test is attempted

## REMOVED Requirements

### Requirement: Local service isolation has executable evidence

**Reason**: RelKit manages no containers.

**Migration**: The image test starts the generated services.

### Requirement: Cloud acceptance remains separately authorized

**Reason**: No cloud acceptance exists.

**Migration**: The image test replaces it.
