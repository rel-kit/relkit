---
"relkit": minor
---

Changed: on Postgres, `relkit db migrate up` and `down` and the migrate entry hold a session advisory lock (`pg_advisory_lock`) instead of running every migration in one transaction. Each migration runs in its own transaction, so a failed migration stops the run with the ones before it applied. A generated migration that adds a vector index builds it with `create index concurrently` and is non-transactional (`isTransactional()` returns `false`), so writes to the table go on while the index builds.
