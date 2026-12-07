---
"@relkit/postgres": minor
---

`postgres()` takes `pool: { max }` for the connections of the database service of `relkit/database`; jobs and events on the entry keep their own pool. `@relkit/postgres/database` carries MikroORM's Postgres driver, loaded only when a database service opens on a `postgres()` entry.
