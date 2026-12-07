---
"@relkit/postgres": minor
"@relkit/cli": minor
---

A job triggered in an invocation of a `relkit/database` service on the jobs' Postgres entry is written through the invocation's transaction with the new `prepareSubmit`: a worker leases it only after the commit, and a rollback removes it. A submission that carries `runId` is stored under that run id.
