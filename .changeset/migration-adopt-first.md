---
"relkit": patch
"@relkit/cli": patch
---

Fixed: `relkit db migrate create` and `relkit auth generate` refuse a first migration on a database whose entity tables already exist but which records no migration, such as one upgraded from Drizzle, with `MigrationAdoptionRefused` and `RELKIT_DB_MIGRATE_FAILED`: "Adopt it first with relkit db migrate create --initial, then create this migration." Before, the migration rebuilt every table of the database.
