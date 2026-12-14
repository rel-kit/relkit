# durable-postgres-backend Specification

## Purpose

Defines the Postgres-backed provider for durable jobs, events and schedules that production
deployments use so state survives restarts and is shared between instances.

## Requirements

### Requirement: Durable jobs on Postgres

The Postgres backend SHALL store jobs durably, lease each run to one worker at a time, retry with the
declared policy and move exhausted runs to a dead-letter state.

#### Scenario: Worker stops mid-run

- **WHEN** a worker stops while it holds a lease
- **THEN** the lease expires and another worker retries the run under the declared policy

### Requirement: Durable events on Postgres

Published events SHALL be stored in Postgres and delivered at least once to every consumer, with
retries tracked independently per consumer.

#### Scenario: One consumer fails

- **WHEN** one consumer of an event fails and another succeeds
- **THEN** only the failed consumer's delivery is retried

### Requirement: Transactional outbox

An event published inside a database transaction SHALL be committed or discarded together with that
transaction's writes. On a Postgres entry that a database of the invocation uses, this SHALL hold for every
publish of the handler, without an explicit `outbox` call; `outbox(database)` SHALL write on the invocation's session.

#### Scenario: Transaction rolls back

- **WHEN** a handler publishes an event inside a transaction that then rolls back
- **THEN** no consumer receives the event

#### Scenario: A publish without the outbox

- **WHEN** a handler writes a row and publishes a durable event on the same Postgres entry without calling
  `outbox`
- **THEN** the event row commits with the handler's row

### Requirement: One run per schedule occurrence

Each schedule occurrence SHALL enqueue exactly one run across every running instance.

#### Scenario: Two instances are running

- **WHEN** two instances are running when a schedule is due
- **THEN** exactly one run is enqueued for that occurrence

### Requirement: State survives restarts and scaling

Jobs, events and schedules SHALL survive process restarts and redeploys and SHALL be shared between
instances.

#### Scenario: All instances are replaced

- **WHEN** every instance is replaced during a redeploy
- **THEN** pending jobs and undelivered events are processed by the new instances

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

### Requirement: The Postgres backend is Core

`@relkit/postgres` SHALL be Core. Its public entries SHALL export what an application configures and
what its generated server and migrations use, and nothing else.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** `@relkit/postgres` declares `core`, none of its source files carries `@experimental`, and
  its guide carries no Labs badge

### Requirement: Producer writes join the invocation's transaction

When a handler publishes an event or triggers a job stored in a Postgres entry that a database of the
invocation uses, the backend SHALL insert the row through the invocation's transaction on that entry, as a
raw insert into RelKit's own tables, and SHALL open that transaction when no write has. Consumers, workers,
leases and schedules SHALL keep their own `@effect/sql-pg` client.

#### Scenario: A run commits with the rows

- **WHEN** a handler writes an order on the jobs' Postgres entry, triggers a job and returns
- **THEN** the run row and the order commit in one transaction, and a worker sees the run only after the
  commit

#### Scenario: A trigger and no other write

- **WHEN** a handler triggers a job stored on its database's Postgres entry, writes nothing else and returns
- **THEN** the run row commits when the handler returns, and it was never held in memory

#### Scenario: A rollback removes the run

- **WHEN** a handler triggers a job on the same entry and then throws
- **THEN** no run row exists, and no worker starts

#### Scenario: Conformance is unchanged

- **WHEN** the jobs and events conformance suites run after the producer path moves
- **THEN** every case passes on Bun, Node 22 and Node 24
