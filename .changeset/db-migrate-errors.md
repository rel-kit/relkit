---
"@relkit/cli": patch
---

`relkit db migrate create | up | down | status` keep the `RELKIT_DB_*` codes, the JSON result and the exit codes: 2 for `RELKIT_DB_CONFIG` (several services without `--database`, no database entry, an in-memory SQLite target), `RELKIT_DB_DEPENDENCY` (a driver package the config or the entry needs is not installed) and `RELKIT_DB_HISTORY` (a migration file that does not load, checked before anything runs); 1 for `RELKIT_DB_MIGRATE_FAILED`. Help needs no application.
