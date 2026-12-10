---
"relkit": patch
---

Fixed: two database failures carry their own code instead of `RELKIT_DB_STATEMENT_FAILED`. A Postgres statement that waits past `lock_timeout`, or whose `NOWAIT` finds a lock, fails with `RELKIT_DB_LOCK_CONFLICT`, as a deadlock already did. A server that refuses or drops the connection, does not answer or shuts down fails with `RELKIT_DB_CONNECTION_FAILED` on Postgres and MySQL; before, `connect ECONNREFUSED` reached the handler as `RELKIT_DB_STATEMENT_FAILED`. The Postgres and MySQL capability scripts now test both codes, and the contract tests of `sql-errors.test.ts` run on Postgres.
