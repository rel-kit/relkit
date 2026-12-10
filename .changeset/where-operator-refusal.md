---
"relkit": minor
---

Breaking: a `where` takes only the operators RelKit declares, `FieldOperators` on a field (`$eq`, `$ne`, `$in`, `$nin`, `$gt`, `$gte`, `$lt`, `$lte`, `$like`, `$ilike`, `$exists`) and `$and`, `$or` and `$not` around conditions. Any other `$` key fails with `RELKIT_DB_WHERE_OPERATOR` before a statement runs: in a repository read or bulk write, a filter's `where` (an object when the entity is defined, a callback when it is turned on), a read of a view, the query builder's `where` and a join condition. Before, such a key did not type-check but reached the database from untyped code, with whatever meaning the ORM beneath gave it. Before: `db.orders.findMany({ where: { status: { $re: "^p" } } as never })` After: `db.orders.findMany({ where: { status: { $like: "p%" } } })`, or `database.query` with `sql` for a condition the declared operators cannot say.
