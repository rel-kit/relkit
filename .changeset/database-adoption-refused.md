---
"relkit": patch
"@relkit/cli": patch
---

`relkit db migrate create --initial` reports why it refuses to adopt a database: the tables of the entities that exist when only some do, or the migrations already recorded when it runs a second time. Before, both were reported as the generic `RELKIT_DB_MIGRATE_FAILED` message.
