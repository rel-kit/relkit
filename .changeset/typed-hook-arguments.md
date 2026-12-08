---
"relkit": minor
---

Breaking: the arguments of an entity's hooks are typed from the entity: `data`, `create` and `update` as its insert or update, `row` as its row and `where` as its key. A hook that reads a field the entity does not have no longer compiles. The type `EntityHooks<Entity>` is exported from `relkit/database`. Before: `afterInsert: ({ row }) => audit(row.totl)` compiled, with `row` a `Record<string, unknown>`. After: `afterInsert: ({ row }) => audit(row.total)`
