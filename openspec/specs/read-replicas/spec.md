# read-replicas Specification

## Purpose
Defines Labs read replicas: an entry that names replicas, functions that declare read access, and read-your-writes by causal consistency, so a read after a write never returns older data than that write.

## Requirements

### Requirement: An entry can name replicas

A SQL `database` entry SHALL accept `replicas`, a list of connection values. Replicas SHALL be a Labs feature
until they are tested on every Tier 1 runtime and have a docs guide.

#### Scenario: A replica is declared

- **WHEN** an application declares `postgres({ replicas: [binding.secret("MAIN_REPLICA_URL")] })`
- **THEN** it compiles, and the replica's value is resolved at startup like any other connection value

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
