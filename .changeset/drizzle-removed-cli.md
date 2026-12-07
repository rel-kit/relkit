---
"@relkit/cli": minor
---

Breaking: bare `relkit db migrate [--config drizzle.config.ts]`, which ran drizzle-kit, is removed and exits with `RELKIT_DB_CONFIG`; use `relkit db migrate create | up | down | status`. `relkit add database` and `relkit add auth` write a `relkit/database` service only, the build and `relkit check` no longer recognise `defineDrizzleService`, the Drizzle production repair is gone, and the `better-auth-account-issuer` rule of `relkit migrate` is removed. Before: `relkit db migrate --config drizzle.config.ts` After: `relkit db migrate up`
