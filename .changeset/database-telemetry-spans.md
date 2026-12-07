---
"relkit": patch
---

`relkit/database` records each repository call, `database.query` and `transaction` as a `relkit.database.<op>` span under the active function, with the fixed label set (`findOne`, `findMany`, `count`, `insert`, `update`, `upsert`, `delete`, `transaction`, `query`, `extension` for custom methods, and `acquire`, `close`, `migrate`). Each span carries `relkit.database.profile`, `relkit.database.entity` and `relkit.database.target` with their OpenTelemetry `db.*` names, and the execution metrics Drizzle's calls had. A failure is traced as a bounded message; the caller still receives the original error. Reads take a `label` shown with their statements.
