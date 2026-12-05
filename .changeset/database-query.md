---
"relkit": minor
---

`database.query(sql\`…\`)` runs raw SQL on a database service: each interpolated value is a bound parameter, `raw(text)` inserts trusted text, and a nested `sql` statement is merged. It runs in the session's transaction as `tx.query`, skips change tracking, and later reads return current values. `relkit/database/advanced` (Labs, `@experimental`) re-exports MikroORM's API and `entityManager(database)`, the session's entity manager; `database.em` does not exist.
