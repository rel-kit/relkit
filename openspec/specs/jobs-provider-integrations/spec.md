## Purpose

Defines optional native jobs services with explicit deployment-specific capabilities, persistence ownership, executable workers and independently verified provider support.

## Requirements

### Requirement: TJ-008 Native state ownership

Jobs MUST NOT require a separate configured job-state service or a mandatory universal Relkit journal.

#### Scenario: Native state ownership

- **WHEN** one remote jobs service is configured
- **THEN** trigger, read and watch require no separate RELKIT database or shadow run journal

### Requirement: TJ-011 Honest retryable mode

Queue-only integrations MUST reject durable task mode when unsupported.

#### Scenario: Honest retryable mode

- **WHEN** a durable task binds to a queue-only job service
- **THEN** activation fails; an explicitly retryable task can use its certified trigger/read subset

### Requirement: TJ-021 Native SDK reuse

Adapters MUST reuse supported native clients for submission/read/observation and MUST NOT reverse-engineer provider realtime protocols.

#### Scenario: Native SDK reuse

- **WHEN** an observer releases the last lease on a native watch
- **THEN** the supported SDK subscription, readers, listeners and timers are closed without implementing a replacement native wire protocol

### Requirement: TJ-038 Capability-checked deployment

Every advertised feature MUST be supported for the pinned SDK/backend/deployment mode and validated before activation.

#### Scenario: Capability-checked deployment

- **WHEN** a deployment requests a capability absent from its pinned SDK/backend/deployment certification
- **THEN** activation fails before accepting tasks and identifies the unsupported combination

### Requirement: TJ-043 Three provider implementations with a scoped certification gate

The jobs integrations SHALL include the Inngest and Trigger.dev adapters and their documentation, without
container recipes. `@relkit/effect-mq` and `effectMq()` SHALL NOT exist. Untested deployment modes SHALL
remain not-tested rather than passed.

#### Scenario: Scoped provider certification

- **WHEN** the adapters are release-checked
- **THEN** each claim has executable evidence or is marked not-tested

#### Scenario: The removed adapter

- **WHEN** an application lists `effectMq()` in `providers`
- **THEN** type checking and `relkit check` report it and name Postgres jobs on a `database` entry

### Requirement: Every adapter deploys native executable work

An advertised adapter SHALL publish/register runnable immutable task definitions, submit/control/query accepted work, bind verified task context, and normalize observations using supported native clients. Factories alone and successful no-op operations SHALL not count as support. Native suspension SHALL bypass application failure/retry/hook normalization and return to its native engine.

Normal generated dev/start/production applications SHALL activate the same verified jobs bindings as direct scoped bootstraps. New task adapters and legacy queue adapters SHALL be distinguished even though both use the existing job capability; incompatible execution-model bindings SHALL fail before activation. API process shutdown SHALL release its owned clients without cancelling accepted native work, and repeated cleanup SHALL not close another owner's resources.

#### Scenario: Native suspension control flow

- **WHEN** a supported SDK parks a sleep-capable handler
- **THEN** the run remains sleeping/continuing rather than failed or completed

#### Scenario: Submission-only adapter

- **WHEN** an integration can send an event but cannot deploy its target task
- **THEN** the integration fails certification

#### Scenario: Legacy provider is selected for a task-backed job

- **WHEN** a new task job selects a provider implementing only legacy queue materialization
- **THEN** activation reports an execution-model capability mismatch before starting a worker or accepting input

#### Scenario: Generated API process stops

- **WHEN** a packed generated application's API process stops while native work remains accepted
- **THEN** its submission/watch clients close and the independently deployed task continues with native recovery and retained state

### Requirement: Capabilities are per deployment and backed by native evidence

Reports SHALL identify provider, SDK/backend/runtime/deployment versions, feature support native/adapter/unsupported/unverified, constraints/limits and passing test evidence. Unverified SHALL not be advertised as production support. Acceptance, retry scope/backoff, sleep, clocks, resources, concurrency, cancel finality, duplicate receipts, version routing, progress/streams/history, scoped filters and recurrence policies SHALL be independently checked.

#### Scenario: Docker differs from cloud

- **WHEN** managed and Docker modes expose different checkpoint or resource behavior
- **THEN** their reports differ and incompatible task requirements fail preflight

#### Scenario: Peer incompatibility

- **WHEN** the SDK of a job adapter requires an incompatible Effect peer
- **THEN** compatibility fails before installation/activation is treated as supported

### Requirement: Hosted job services need an explicit address

`inngest()` and `trigger()` SHALL require an address from their documented variable or an option, and
SHALL NOT fall back to a loopback address in any environment. The `RELKIT_INNGEST_BASE_URL` and
`RELKIT_INNGEST_SERVE_ORIGIN` overrides SHALL NOT be read.

#### Scenario: Address is missing

- **WHEN** an application with `inngest()` in `providers` starts and `INNGEST_BASE_URL` is not set
- **THEN** it does not become ready and names the variable

#### Scenario: Only the old override is set

- **WHEN** `RELKIT_INNGEST_BASE_URL` is set and `INNGEST_BASE_URL` is not
- **THEN** the application does not become ready and names `INNGEST_BASE_URL`

### Requirement: RelKit makes the run id of a triggered job

`trigger` SHALL return a run id that RelKit makes, a UUIDv7, before anything is sent. An integration that sends
to a job service SHALL pass that id as the service's idempotency or dedupe key, and reading a run by that id
SHALL find it. A send held for a database commit SHALL be at most once.

#### Scenario: A Trigger.dev job

- **WHEN** a handler triggers a Trigger.dev job and commits
- **THEN** the run is created with the returned id as its idempotency key, and `runs get` with that id finds it

#### Scenario: The same id is sent twice

- **WHEN** an integration sends the same run id to its service twice
- **THEN** the service creates one run for that id
