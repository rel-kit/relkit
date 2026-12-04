# durable-postgres-backend Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
