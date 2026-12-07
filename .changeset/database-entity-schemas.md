---
"relkit": minor
"@relkit/cli": minor
---

Every payload of an entity is read from `Entity.schema`: `row`, `insert`, `update`, `id` and `page`, Standard Schema values with `pick`, `omit`, `partial`, `extend` (fields of any Standard Schema library) and, on `row`, `with` for populated relations. `Entity.schema.page(rowSchema)` is a page of another row shape. Each converts to JSON Schema for the OpenAPI document, request inference and tools; a datetime takes an ISO 8601 string in an insert or update and gives a `Date`. `context.database.zodSchemas` is removed: Before: `context.database.zodSchemas.users.insert` After: `User.schema.insert`. Routes and other services may import a database service's `entities/*.entity.ts` files.
