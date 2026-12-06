---
"@relkit/cli": minor
"create-relkit": minor
---

`relkit add database --driver <sqlite | postgres>` now creates a `relkit/database` service: the `database` entry in `relkit.config.ts` unless one exists (`sqlite({ path: "./.relkit/state/app.sqlite" })` or `postgres()`), an example entity, the service, and the scripts `db:generate` (`relkit db migrate create`) and `db:migrate` (`relkit db migrate up`). It installs only the driver's RelKit package (`@relkit/postgres` for Postgres, nothing for SQLite). The `--orm` and `--dialect` options are removed.

Before: `relkit add database --orm drizzle --dialect postgresql`

After: `relkit add database --driver postgres`

`relkit add auth` on an app with a `relkit/database` service adds the next step `relkit auth generate` instead of Drizzle tables; without a database service it still creates a Drizzle database for now.
