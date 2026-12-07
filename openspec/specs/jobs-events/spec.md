## Purpose

Defines typed asynchronous jobs, schedules, versioned events, generic trigger listeners, and explicit ephemeral or durable delivery and recovery semantics.

## Requirements

### Requirement: Typed at-least-once jobs

New jobs SHALL bind tasks and infer their schemas; trigger SHALL acknowledge native durable acceptance
with a RunHandle before any task result is available. Function-target jobs, job-owned execution
policies and the legacy jobs entry point SHALL NOT exist.

#### Scenario: Valid job is enqueued

- **WHEN** application code triggers a task-backed job with valid input
- **THEN** the provider validates and durably accepts it, returns a run handle with acceptance
  metadata, and eventually runs the task through the common engine with source `job`

#### Scenario: Invalid job input is enqueued

- **WHEN** trigger input violates the task's input schema
- **THEN** the request is rejected before a durable record or task run is created

### Requirement: Observable job state machine

Task-backed runs SHALL normalize queued, delayed, running, sleeping, retrying, completed, failed,
cancelled, timed-out and unknown native states. Cancellation request metadata SHALL be distinct from
terminal cancellation, native evidence SHALL decide finality, and event delivery SHALL remain
unchanged.

#### Scenario: Retryable attempt fails

- **WHEN** a task run attempt fails with a retryable classification and attempts remain
- **THEN** the run enters the retrying or delayed state using the declared backoff policy and becomes
  runnable after deterministic clock advancement

#### Scenario: Attempts are exhausted

- **WHEN** a task run reaches its maximum attempts without success
- **THEN** it ends failed, or dead-lettered on backends that support it, with safe failure metadata
  visible to query and admin APIs

#### Scenario: Lease expires during recovery

- **WHEN** startup or the active clock detects an expired lease on a running task run
- **THEN** the run returns to a runnable state without an invented recovered state or two active
  owners

### Requirement: Lease and crash recovery

Task-backed providers SHALL recover accepted, queued, delayed, sleeping and retrying work through
native persistence and fencing with the stated durability window and no memory fallback, SHALL
quarantine malformed records, and SHALL document at-least-once effects.

#### Scenario: Worker crashes after handler success before acknowledgement

- **WHEN** a worker stops after a task succeeds but before durable acknowledgement
- **THEN** the lease eventually expires and redelivery may occur, proving documented at-least-once
  rather than exactly-once semantics

### Requirement: Job idempotency and concurrency

Idempotency SHALL suppress duplicates only within its documented native scope and retention.
Concurrency SHALL be task-owned and distributed across application, environment, jobs service, task
and optional canonical key, including replicas, bindings and versions. Trusted scope and stable job
identity SHALL namespace duplicate submission; original receipt recovery SHALL be explicitly supported
or refused.

#### Scenario: Duplicate key is retained

- **WHEN** equivalent job input is enqueued again while its idempotency record is active
- **THEN** the provider applies the declared duplicate behavior and exposes acceptance metadata
  without claiming universal exactly-once execution

### Requirement: Deterministic schedules

Task-backed schedules SHALL validate five-field cron with explicit IANA timezone or an exclusive
positive readable interval, canonical static input and supported overlap/misfire policy before
activation. Native recurrence SHALL own durable ticking and publish its actual downtime/DST/overlap
behavior.

#### Scenario: Scheduled run overlaps

- **WHEN** a schedule fires while the previous run of that schedule is still active
- **THEN** the declared overlap policy deterministically skips or admits the run

#### Scenario: Cron is invalid

- **WHEN** a schedule has invalid syntax or missing required static input
- **THEN** compilation fails before runtime startup with a source-located diagnostic

### Requirement: TJ-034 Native scheduling only

Schedules MUST use native durable recurrence and publish their actual overlap/misfire policy.

#### Scenario: Native scheduling only

- **WHEN** a native scheduler recovers after downtime spanning multiple ticks
- **THEN** recovery follows the published native overlap/misfire policy without a hidden process-local cron fallback

### Requirement: Native schedule reconciliation preserves ownership and accepted builds

Schedules SHALL be stably scoped to application/environment/service/job/schedule, reconciled idempotently only after the target build is ready, and preserve unrelated or operator-owned dynamic schedules. Rollout SHALL atomically switch or pin future ticks through supported native APIs without moving accepted runs. Delay SHALL start at acceptance, absolute at SHALL require timezone and be exclusive with delay, and scheduledFor SHALL preserve the intended instant even if execution starts late.

Removing a static declaration SHALL remove only its previously owned native schedule. Deployment SHALL preserve operator pauses, including target/input updates, until explicit authorized resume. Static input SHALL be canonicalized with executable validation at compilation and dynamic input at upsert; ticks SHALL reuse its pinned canonical schema/input, fresh run identity and persisted trusted scope without replaying transforms/defaults or constructing a browser session. Ambiguous reconciliation SHALL not be reported as successful activation.

#### Scenario: Reconcile acknowledgement lost

- **WHEN** native creation succeeds but its deployment response is lost
- **THEN** reconciliation retries the same ownership identity without duplicate schedules or ticks

#### Scenario: Static and dynamic ownership collide

- **WHEN** a deployment declares a schedule ID already owned by an operator
- **THEN** it reports conflict instead of overwriting or deleting operator state

#### Scenario: Past absolute submission

- **WHEN** at is in the past and admission uses the default
- **THEN** work becomes eligible now and recorded scheduling intent is preserved

#### Scenario: Paused schedule survives deployment

- **WHEN** an operator pauses a static schedule and a deployment updates its task build
- **THEN** the schedule remains paused with the compatible target until explicitly resumed

#### Scenario: Static schedule is removed

- **WHEN** a previously deployed static declaration is removed
- **THEN** its owned recurrence is deleted idempotently while operator-created schedules remain untouched

#### Scenario: Schedule input has a transform

- **WHEN** a scheduled input is transformed during declaration validation or authorized upsert
- **THEN** every tick validates the same canonical value without rerunning the caller transform and retains its trusted native ownership scope

#### Scenario: Consecutive ticks have identical input

- **WHEN** two schedule slots use identical input with a payload-derived admission key, and one slot is delivered twice
- **THEN** native occurrence identity produces one run per slot, recovers the duplicate slot's original run and does not suppress the next slot using the trigger admission key

### Requirement: Versioned event contracts and envelopes

An event SHALL have an explicit stable ID, an optional positive integer version defaulting to `1`, validated `input`, and optional sensitive-field metadata; publishing SHALL create a validated envelope with instance/event/version/time, key, attributes, correlation, causation invocation, and trace information.

#### Scenario: Event is published from a function

- **WHEN** a function declares the event ID in `publishes` and publishes valid input
- **THEN** the provider validates it, creates one correlated envelope, and returns acceptance metadata without waiting for consumers

#### Scenario: Event payload is invalid

- **WHEN** publication input violates the event schema
- **THEN** publication is rejected before any delivery is accepted

### Requirement: Independent event fan-out

One accepted event SHALL fan out to every matching event trigger independently, and one trigger's failure SHALL NOT revoke or roll back deliveries already accepted for other triggers.

#### Scenario: One of two listeners fails

- **WHEN** two durable listeners match an event and one target fails
- **THEN** the successful listener can complete while the failing listener follows its own retry/dead-letter policy

### Requirement: Explicit event delivery modes

Listeners SHALL default to durable at-least-once delivery with the current one-attempt retry policy unless configured otherwise; ephemeral listeners SHALL provide transient delivery with no restart-recovery claim, while durable listeners SHALL persist acceptance, use leases/retries/dead-lettering, recover after restart, and allow duplicate delivery after an acknowledgement gap.

#### Scenario: Delivery is omitted

- **WHEN** a listener does not declare `delivery`
- **THEN** compilation and runtime use durable delivery with one attempt unless a retry policy is supplied

#### Scenario: Ephemeral provider restarts

- **WHEN** an ephemeral event has not completed delivery before process loss
- **THEN** the provider does not claim or synthesize recovery

#### Scenario: Durable provider restarts

- **WHEN** accepted durable delivery state exists across restart
- **THEN** pending or expired work is recovered and can be drained through the common function engine

### Requirement: Event ordering capability is honest

Providers SHALL expose whether per-key ordering is supported, and application-visible behavior and contract tests SHALL follow the declared capability without implying global ordering.

#### Scenario: Ordering is unsupported

- **WHEN** the provider reports no ordered-by-key capability
- **THEN** the runtime and inspector do not promise ordered delivery for equal event keys

### Requirement: Deterministic async test controls

The testing harness SHALL let tests enqueue/run/drain jobs and publish/deliver events one item at a time, advance time explicitly, inspect state, inject named failure points, and restart against shared state without arbitrary sleeps.

#### Scenario: Retry delay is tested

- **WHEN** a test causes a retryable job or event failure
- **THEN** it observes delayed state, advances the deterministic clock by the required duration, and then runs the next attempt

### Requirement: Declared-error retry hints constrain asynchronous delivery

Job attempts and durable event-listener deliveries SHALL combine their retry policy with a thrown declared error's normalized retry classification; omitted or `never` retry metadata SHALL make that declared application failure non-retryable, while `later` SHALL permit another policy-bounded attempt.

#### Scenario: Non-retryable declared error is thrown

- **WHEN** a job or durable event listener throws a declared error whose retry metadata is omitted or `never`
- **THEN** the delivery does not schedule another application attempt even when its general retry policy has attempts remaining

#### Scenario: Retryable declared error is thrown

- **WHEN** a job or durable event listener throws a declared error classified as `later` and attempts remain
- **THEN** the delivery enters its delayed state and follows its own retry/dead-letter lifecycle

### Requirement: Declared retry delay is a minimum hint

When a retryable declared error supplies `afterMs`, the next job or durable event-listener attempt SHALL be scheduled no sooner than both the policy-calculated delay and the error hint, subject to remaining attempts, cancellation, and the effective deadline.

#### Scenario: Error hint exceeds policy backoff

- **WHEN** policy backoff is 500 milliseconds and the declared error specifies `afterMs: 2000`
- **THEN** deterministic delivery remains delayed for at least 2000 milliseconds

#### Scenario: Policy backoff exceeds error hint

- **WHEN** policy backoff is 5000 milliseconds and the declared error specifies `afterMs: 1000`
- **THEN** deterministic delivery remains delayed for at least 5000 milliseconds

#### Scenario: Direct invocation receives retryable error

- **WHEN** the same retryable error is thrown from an ordinary direct function invocation
- **THEN** the engine returns the normalized failure without automatically repeating the invocation

### Requirement: Exact event functions consume independently

Each `defineEventFunction` SHALL bind one exact known event ID to one authored event-only function and one generated trigger; accepted events SHALL still fan out to zero, one, or many matching triggers whose acknowledgement, retry, replay, and dead-letter state remain independent.

#### Scenario: Two event functions receive one event

- **WHEN** two durable event functions name the same event and one handler fails
- **THEN** the successful delivery completes while the failed delivery follows only its own retry and dead-letter policy

### Requirement: Event function context preserves delivery metadata

An event function SHALL receive parsed event input and a context separating event identity, one-based delivery attempt/replay state, and trace/correlation/causation metadata while retaining ordinary declared managed capabilities.

#### Scenario: Retried delivery reaches a handler

- **WHEN** a durable delivery is retried
- **THEN** `context.trigger.delivery.attempt` increases, replay state is accurate, and the accepted envelope identity remains available

### Requirement: Job and event runtimes use provider bindings

Job and event execution SHALL resolve independent physical profiles through the common provider-binding and runtime-integration plans, construct only graph-required bindings, and isolate each binding's configuration, credentials, health, and lifecycle from every other capability.

#### Scenario: Connected queue and infrastructure event bus coexist

- **WHEN** jobs select a configured queue adapter and events select an infrastructure-owned event adapter
- **THEN** runtime wires each independently and deployment creates lifecycle operations only for the infrastructure-owned binding

#### Scenario: One async integration is unavailable

- **WHEN** an unused event profile lacks required values while the graph requires only jobs
- **THEN** job readiness is unaffected and the event runtime is not loaded

### Requirement: Durable causal propagation

Event publications and job enqueues SHALL have producer spans covering validation and provider acceptance, with propagation created inside the producer and stored separately from payloads. Local, AWS, generated and test transports SHALL preserve it across queue transitions, restart, retries, replay and administrative retry. Idempotent duplicate enqueue SHALL preserve original causation.

#### Scenario: Worker retries after restart

- **WHEN** a durable item restarts and retries
- **THEN** its stable event/job identity and origin remain, while each attempt receives fresh trace/span/invocation IDs linked to the original producer

### Requirement: Detached consumer lifecycle

Each delivery/attempt SHALL start a fresh consumer trace linked to its producer, never a synchronous-delivery special case. Durable work SHALL NOT inherit request signal or deadline. Recording SHALL cover acknowledgement only where the adapter owns it, otherwise identify handler-only observation. Scheduled work SHALL start fresh without request identity.

#### Scenario: Request terminates before fan-out

- **WHEN** the HTTP response completes or cancels before event fan-out or job execution
- **THEN** workers proceed independently and remain linked to the originating request

#### Scenario: Telemetry metadata is malformed

- **WHEN** otherwise valid work contains absent or invalid propagation metadata
- **THEN** payload processing continues with fresh context rather than rejecting the work

### Requirement: Schedules fire once per occurrence across instances

Each schedule occurrence SHALL enqueue exactly one run however many application instances are
running, and each scheduled run SHALL carry its occurrence time as part of its identity.

#### Scenario: Two instances share a durable backend

- **WHEN** two instances run the built-in scheduler against the same durable backend
- **THEN** one run is enqueued per occurrence

### Requirement: Delivery guarantees are documented

The docs SHALL state that durable jobs and events are delivered at least once, that recovered runs
execute again, and how to make handlers idempotent with keys.

#### Scenario: Developer reads the jobs guide

- **WHEN** a developer opens the jobs guide
- **THEN** it explains at-least-once delivery, re-runs after recovery and idempotency keys, with an
  example

### Requirement: Sensitive event fields are redacted where the payload is recorded

The fields an event lists in `sensitiveFields` SHALL be replaced by the redaction marker wherever RelKit records the event's payload or shows it to someone other than the handler: logs, telemetry and exported telemetry, the Inspector's records and payload views, and error reports. Handlers, event functions and replay SHALL receive the payload unchanged.

#### Scenario: A delivery is recorded

- **WHEN** an event with a sensitive field is published and delivered to an event function
- **THEN** the recorded payload of the publication and of the delivery carries the marker in place of the field, and the function receives the field's value

### Requirement: Event delivery modes and stores

An event function with `delivery: "ephemeral"` SHALL run in process with no store and no event provider.
A durable event function SHALL need a Postgres `database`, and SHALL never be run as ephemeral in its place.

#### Scenario: Ephemeral event without a database

- **WHEN** an application with no `database` publishes an event whose function is ephemeral
- **THEN** the function runs

#### Scenario: Durable event without a database

- **WHEN** an application with a durable event function and no Postgres `database` is checked
- **THEN** the check fails and names the function, the `database` key and `delivery: "ephemeral"`

### Requirement: An event function without a connection uses the default entry

An event function that names no `connection` SHALL use the same entry as an event without one: the Postgres
`database` entry `default`, or the only one. A named entry SHALL be kept and checked against the application's
entries.

#### Scenario: Only one named entry

- **WHEN** an application has one Postgres `database` entry keyed `main` and an event function without `connection`
- **THEN** the application compiles without a diagnostic and the function's trigger is bound to `main`

#### Scenario: A default beside another entry

- **WHEN** an application has Postgres `database` entries `default` and `audit`, and an event function has no `connection`
- **THEN** the function's trigger is bound to `default`

### Requirement: Publishes follow the database commit

An event published inside a handler SHALL leave the invocation only after its database transactions commit,
and SHALL be dropped when they roll back. The publish record SHALL carry which outcome happened. A function
with `transaction: "per-call"` SHALL publish after the commit of the write before it.

#### Scenario: A consumer reads the row

- **WHEN** a handler inserts an order, publishes `orderPlaced` and returns
- **THEN** the event function finds the order

#### Scenario: A handler rolls back

- **WHEN** a handler publishes an event and then throws
- **THEN** no consumer receives the event, and the publish record says it was dropped

### Requirement: A publish on the invocation's Postgres entry is a write

An event stored in a Postgres `database` entry that a database of the invocation uses SHALL be written
through the invocation's transaction on that entry. Such a publish is a write: it SHALL open the transaction
when no write has, and SHALL NOT be held in memory.

#### Scenario: Events on the same Postgres entry

- **WHEN** durable events and the database service use the same Postgres entry
- **THEN** the event row and the handler's rows commit in one transaction

#### Scenario: A durable publish and no other write

- **WHEN** a handler publishes a durable event stored on its database's Postgres entry, before its first
  write or with no write at all, and returns
- **THEN** the event row was written in the invocation's transaction and commits with it; it is never held
  in memory

#### Scenario: The outbox is called directly

- **WHEN** a handler calls `outbox(database).publish(event, payload)`
- **THEN** the event is written on the invocation's session and is visible to consumers only after the commit

### Requirement: Other publishes are held until the handler ends

Every publish that is not stored in a Postgres entry that a database of the invocation uses SHALL be held in
memory and sent when the handler ends: after the commit on success, dropped on failure. This SHALL hold for
Redis, another entry and a SQLite database, also when the publish comes before the first write or the handler
writes nothing. A held publish SHALL be sent at most once: a crash between the commit and the send loses it.

#### Scenario: A publish before the first write

- **WHEN** a handler publishes an event to Redis, then writes a row, then returns
- **THEN** the event is sent only after the row is committed

#### Scenario: The process stops after the commit

- **WHEN** the process stops after a commit and before a held publish is sent
- **THEN** the rows stay committed and the event is not sent; the docs name this limit

### Requirement: Job triggers follow the database commit

`trigger` inside a handler SHALL return a run id that RelKit makes, a UUIDv7, at once. A run stored in the same
Postgres entry SHALL be inserted through the handler's transaction, which the trigger opens when no write
has. A send to a job service SHALL be held, sent
after the commit at most once with the id as its idempotency key, and dropped on rollback; a failure after the
commit SHALL be reported with the run id. On rollback no run SHALL exist.

#### Scenario: A job is triggered before more writes

- **WHEN** a handler triggers a job, receives its run id, writes a row and returns
- **THEN** the job starts only after the commit and finds the row

#### Scenario: A triggered job and a rollback

- **WHEN** a handler triggers a job and then throws
- **THEN** no run exists for the returned id

#### Scenario: The id names the run at the service

- **WHEN** a handler triggers an Inngest job and the handler commits
- **THEN** the run at Inngest carries the returned id as its idempotency key, and reading the run by that id
  finds it

#### Scenario: A job service is unreachable after the commit

- **WHEN** the handler's transaction commits and the send to the job service fails
- **THEN** the rows stay committed and the failure is recorded with the run id
