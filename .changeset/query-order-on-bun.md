---
"relkit": patch
---

Fixed: on Bun, a SQL database call could now and then lose part of its statement, without an error. Upgrade if you run RelKit on Bun with SQLite, Postgres or MySQL. A `where` or an entity filter on a path inside a `t.json()` field could be dropped: reads then returned rows it excludes, and `updateMany` or `deleteMany` with no other condition changed or deleted every row. `queryBuilder` could also lose its `orderBy` or `having`. Node was not affected.
