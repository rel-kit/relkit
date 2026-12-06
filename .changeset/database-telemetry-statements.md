---
"relkit": patch
---

`relkit/database` records each SQL statement as a `db.statement` event on its database span: the statement text, its duration, the target and the read's `label`, never a parameter value. A span keeps `telemetry.database.maxStatementsPerSpan` statements (50 by default) and reports the rest as `relkit.database.statements.dropped`; `statements: "off"` records none. RelKit's MikroORM logger keeps the `query-params` namespace off in every mode, whatever MikroORM's debug setting says.
