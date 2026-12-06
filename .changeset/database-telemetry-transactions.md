---
"relkit": patch
---

`relkit/database` records the transaction of an invocation as a `relkit.database.transaction` span under its function, from the first write to the commit or the rollback, with `relkit.database.outcome` set to `commit` or `rollback`; an explicit `transaction` records its outcome too. A single-row write records `creates`, `updates` or `deletes` on its span, and a bulk method, `upsert` or `database.query` the number of rows. A statement at least `telemetry.database.slowQueryMs` slow (200 by default) writes one `warn` record, `RELKIT_DB_SLOW_QUERY`, with its text and trace. Database spans carry their OpenTelemetry `db.*` names, so OTLP export shows the entry key, the entity and the operation.
