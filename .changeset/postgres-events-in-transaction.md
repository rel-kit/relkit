---
"@relkit/postgres": minor
"relkit": minor
"@relkit/cli": minor
---

A durable event published in a handler whose database service of `relkit/database` opened the same `postgres()` entry is written through the invocation's transaction: its consumers see it only after the commit, a rollback removes it, and the publish opens the transaction when no write has. The Postgres event provider gains `prepare`, `afterCommit` and `profile` for this; consumers, workers, leases and schedules stay on `@effect/sql-pg`.
