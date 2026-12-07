# jobs-events Delta

## ADDED Requirements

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
