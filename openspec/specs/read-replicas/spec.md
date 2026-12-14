# read-replicas Specification

## Purpose

Defines Labs read replicas: an entry that names replicas, functions that declare read access, and read-your-writes by causal consistency, so a read after a write never returns older data than that write.

## Requirements

### Requirement: An entry can name replicas

A `postgres()`, `mysql()` or `mongo()` `database` entry SHALL accept `replicas`, a list of connection values,
and `replicaWaitMs`, how long a read waits for a replica to catch up. Replicas SHALL be a Core feature.
`replicas` on a `sqlite()` entry SHALL NOT type-check.

#### Scenario: A replica is declared

- **WHEN** an application declares `postgres({ replicas: [binding.secret("MAIN_REPLICA_URL")] })`
- **THEN** it compiles, and the replica's value is resolved at startup like any other connection value

#### Scenario: A replica on SQLite

- **WHEN** an application declares `replicas` on a `sqlite()` entry
- **THEN** type-checking reports it

### Requirement: Functions declare their database access

A function SHALL accept `database: "read" | "write"`, with `"write"` when it is omitted. A `"read"` function
SHALL run its queries on a replica when the entry has one, and SHALL reject write methods in type-checking and
at run time. Statements SHALL carry whether they ran on the primary or on a replica.

#### Scenario: A read function

- **WHEN** a function with `database: "read"` calls `findMany` on an entry with a replica
- **THEN** the statement runs on the replica and its record says `replica`

#### Scenario: A write in a read function

- **WHEN** a function with `database: "read"` calls `insert`
- **THEN** type-checking reports it, and the call is rejected at run time without touching the database

#### Scenario: No replica is declared

- **WHEN** a `"read"` function runs on an entry without replicas
- **THEN** it reads from the primary

### Requirement: A read after a write never returns older data

A commit SHALL record the write's position on the primary and return it to the caller as a causal token, in the
`relkit-causal-token` response header and the `relkit_causal` cookie. A read function SHALL read from a replica
only when that replica has replayed past the caller's token, and SHALL read from the primary otherwise. A
function with `consistency: "eventual"` SHALL skip the check. The generated client SHALL send the latest token
it received.

#### Scenario: The replica lags

- **WHEN** a caller writes a row and, in its next request, a read function reads it while the replica has not
  replayed the write
- **THEN** the read runs on the primary and returns the written row, and its record names the reason

#### Scenario: The replica has caught up

- **WHEN** the replica has replayed past the caller's token
- **THEN** the read runs on the replica

#### Scenario: An eventual read

- **WHEN** a read function declares `consistency: "eventual"` and the replica lags
- **THEN** the read runs on the replica

### Requirement: The causal token is signed and keeps a version

The token SHALL be `v1.<payload>.<signature>` at 1.0, signed with HMAC-SHA256 by a key of the application. A
server SHALL accept the current key and the previous one. A token with a bad signature, an unknown version or
a payload it cannot parse SHALL be treated as no token. A later format SHALL be accepted beside the previous
one for at least one minor release.

#### Scenario: A forged token

- **WHEN** a request carries a token the server did not sign, with a position ahead of the primary
- **THEN** the read runs as for a caller without a token and does not wait for a replica

#### Scenario: The key is rotated

- **WHEN** a request carries a token signed with the previous key
- **THEN** the token is honoured

#### Scenario: An unknown token version

- **WHEN** a request carries a token with a version prefix the server does not know
- **THEN** the request succeeds and its reads run as for a caller without a token

### Requirement: Replicas need a signing key in production

An application that declares replicas and has no signing key SHALL fail to start in production with a coded
error that names the variable. In development it SHALL use a key of the process.

#### Scenario: Production without a key

- **WHEN** a production server starts with replicas declared and no signing key
- **THEN** it stops before serving a request, and the error names the variable to set

### Requirement: Replicas are tested on a real pair

The Core runtime workflow SHALL start a primary and a replica for Postgres, MySQL and MongoDB and run the lag
tests on Bun, Node 22 and Node 24, on pull requests that change the database area and in the nightly run.

#### Scenario: A pull request changes replica routing

- **WHEN** a pull request changes a file of the database area
- **THEN** the replica job runs on the three runtimes, and a failure blocks the merge
