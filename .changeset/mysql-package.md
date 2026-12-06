---
"@relkit/mysql": minor
---

New package `@relkit/mysql` (Core): `mysql()` is a `database` entry of `defineApp` that reads `MYSQL_URL` (a named entry `<KEY>_MYSQL_URL` first, never `DATABASE_URL`), and `@relkit/mysql/database` carries MikroORM's MySQL driver for `relkit/database`.
