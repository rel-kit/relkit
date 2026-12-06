---
"@relkit/cli": minor
---

`relkit db migrate create | up | down | status` manage the migrations of a `relkit/database` service, with `--database`, `--name`, `--initial`, `--to` and `--check`. `create` writes a migration from the entity changes and applies nothing; `up` applies each pending migration once; `status --check` fails with `RELKIT_DB_MIGRATION_PENDING` or `RELKIT_DB_SCHEMA_DRIFT`. Before: `relkit db migrate --config drizzle.config.ts`. After: `relkit db migrate up`. The bare command still runs drizzle-kit for an application on `@relkit/drizzle` until that package is removed.
