---
"relkit": minor
---

Breaking: Drizzle is removed. The graph capability `drizzle` and its table metadata types are gone; a database service is the `database` capability of `relkit/database`. Adoption of a Drizzle-created database (`relkit db migrate create --initial`) still ignores the old `__drizzle_migrations` log. Before: `defineDrizzleService({ schema })` After: `defineDatabase({ entities })`
