# jobs-provider-integrations Delta

## ADDED Requirements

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

## MODIFIED Requirements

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

### Requirement: TJ-011 Honest retryable mode

Queue-only integrations MUST reject durable task mode when unsupported.

#### Scenario: Honest retryable mode

- **WHEN** a durable task binds to a queue-only job service
- **THEN** activation fails; an explicitly retryable task can use its certified trigger/read subset

### Requirement: Capabilities are per deployment and backed by native evidence

Reports SHALL identify provider, SDK/backend/runtime/deployment versions, feature support native/adapter/unsupported/unverified, constraints/limits and passing test evidence. Unverified SHALL not be advertised as production support. Acceptance, retry scope/backoff, sleep, clocks, resources, concurrency, cancel finality, duplicate receipts, version routing, progress/streams/history, scoped filters and recurrence policies SHALL be independently checked.

#### Scenario: Docker differs from cloud

- **WHEN** managed and Docker modes expose different checkpoint or resource behavior
- **THEN** their reports differ and incompatible task requirements fail preflight

#### Scenario: Peer incompatibility

- **WHEN** the SDK of a job adapter requires an incompatible Effect peer
- **THEN** compatibility fails before installation/activation is treated as supported
