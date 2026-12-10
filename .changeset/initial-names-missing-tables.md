---
"relkit": patch
---

Fixed: `relkit db migrate create --initial` on a database that has only some tables of the entities, such as one adopted from Drizzle after `audit: true` or a new entity was added, refuses with `MigrationAdoptionRefused` and names the missing tables: "leave out the new entities and audit: true, adopt it, then add them back and run relkit db migrate create." Before, MikroORM's refusal reached the command as `RELKIT_DB_MIGRATE_FAILED`, "Migration failed", with no table named.
