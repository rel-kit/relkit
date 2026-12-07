---
"relkit": patch
---

A migration of a `relkit/database` service never creates, changes or drops RelKit's own jobs and events tables, under the Postgres entry's `tablePrefix` (`relkit` by default), nor an old Drizzle migration log. The resolved database entry now carries `tablePrefix`.
