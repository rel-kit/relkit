---
"@relkit/postgres": minor
---

The Postgres durable backend (`@relkit/postgres`) is Core: its jobs and events conformance suites and the one-run-per-schedule-occurrence check now run on Bun, Node 22 and Node 24 in CI, and its exports no longer carry `@experimental`.

`@relkit/postgres` no longer exports its internals. They were Labs exports that only the package itself used, so nothing replaces them:
`postgresIntegration`, `postgresConnectionContract`, `postgresTables`, `postgresBackendSql` and `createEventEnvelope` from `@relkit/postgres`, and `openPostgresDatabase`, `PostgresBackendError`, `PostgresRunNotFoundError`, `occurrenceIdentity`, `workerRole` and `PostgresWorkerRole` from `@relkit/postgres/runtime`. Select the backend with `postgresJob()` and `postgresEvent()` and set the role with `RELKIT_WORKER_ROLE`, as before.
