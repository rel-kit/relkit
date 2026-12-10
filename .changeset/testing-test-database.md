---
"@relkit/testing": minor
---

Breaking: `createTestDatabase` returns a `TestDatabase` with `dialect`, `context` and `close`, in place of the internal activation, which carried MikroORM's instance as `orm`. The types `TestDatabase`, `TestDatabaseKind` and `TestDatabaseOptions` are exported. Before: `const { orm, context } = await createTestDatabase(database)` After: `const { context, close } = await createTestDatabase(database)`
