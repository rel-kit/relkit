---
"relkit": patch
---

Fixed: a first `relkit db migrate create` (and `relkit auth generate`) on a database with no snapshot yet leaves the tables RelKit skips alone, such as an adopted database's `__drizzle_migrations` log and RelKit's own `relkit_*` tables. Before, the schema generator was built before RelKit set its skipped tables, so the migration dropped the Drizzle log.
