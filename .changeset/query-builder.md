---
"relkit": minor
---

`queryBuilder(database, Entity)` of `relkit/database` reads what the repositories cannot: totals per group, fields of a related entity, aggregates. It takes `select`, `where`, `join`, `leftJoin`, `groupBy`, `having`, `orderBy`, `limit` and `offset`, runs with `all`, `one` and `count`, and `select` takes the aggregate helpers `count`, `sum`, `avg`, `min` and `max`. It is read-only, runs in the invocation's transaction, applies the enabled filters of the entity and of each joined entity, and is a type error for an entity of a `mongo()` entry. Example: `queryBuilder(context.database, Order).select({ status: "status", revenue: sum("total") }).groupBy("status").all()`.
