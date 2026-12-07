---
"relkit": minor
---

Labs: entities take `hooks` (`before`/`after` of `insert`, `update`, `upsert` and `delete`) and `audit: true`. A key write, its hooks and its audit record share one savepoint; a throwing hook fails the write with `RELKIT_DB_HOOK_FAILED` and names the hook on the write's span, and each hook run is a `relkit.database.hook` span. The audit trail, `audit_records`, records who changed which fields, never their values; bulk methods and `database.query` write no record. The guide is at `/docs/modules/database/hooks-and-audit`.
