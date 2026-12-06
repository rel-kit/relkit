---
"@relkit/mongodb": minor
---

New package `@relkit/mongodb` (Core): `mongo()` is a `database` entry of `defineApp` that reads `MONGO_URL` (a named entry `<KEY>_MONGO_URL` first, never `DATABASE_URL`); `@relkit/mongodb/database` carries MikroORM's MongoDB driver and the migrations of a MongoDB service; `@relkit/mongodb/migrations` exports `Migration`, the base class of a hand-written MongoDB migration, with `createSearchIndex`, which waits until a vector search index is queryable.
