---
"create-relkit": patch
---

The agent skill of every template teaches `relkit/database`: entities with `extend`, `Entity.schema`, repositories and filters, `database.query`, pagination with `page` and `perPage`, one transaction per invocation with a savepoint per write and `transaction: "per-call"`, sends after the commit, `telemetry.database`, `relkit db migrate create | up | down | status`, the migrate entry and readiness, the generated auth entities and the test database.
