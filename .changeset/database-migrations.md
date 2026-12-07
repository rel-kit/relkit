---
"relkit": patch
---

`relkit/database/migrations` opens the migrations of a `relkit/database` service: MikroORM's migrator on the service's own connection, with migration files that import `Migration` from `relkit/database/migrations`, a `.snapshot.json` written only when a migration is created, RelKit's `relkit_*` tables and an old Drizzle log left out of every diff, and a Postgres advisory lock around `up` and `down`. `relkit` now carries `@mikro-orm/migrations`.
