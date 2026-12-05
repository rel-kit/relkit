---
"relkit": minor
"@relkit/testing": minor
"@relkit/cli": minor
---

The repositories of `relkit/database`: `findOne`, `findOneOrFail`, `findMany` (limit 100 by default), `count`, `insert`, `insertMany`, `update`, `updateMany`, `upsert`, `delete`, `deleteMany` and `transaction`, with MikroORM's `where`, `orderBy` and `populate` formats. `update`, `delete` and `upsert` take one complete primary or unique key (`RELKIT_DB_WRITE_KEY`, `RELKIT_DB_UPSERT_KEY`); `upsert` and `update` are one statement with `returning` on Postgres and SQLite. An `undefined` filter value is dropped in a read and fails a bulk write (`RELKIT_DB_FILTER_UNDEFINED`). Rows are plain objects. `relkit/runtime/bun/sqlite` and `relkit/runtime/node/sqlite` provide the SQLite dialects, and `createTestDatabase` of `@relkit/testing` opens a service on in-memory SQLite. `relkit check` registers `defineDatabase` services and types `context.database` from them.
