---
"@relkit/testing": minor
---

Test applications open their `relkit/database` services on a fresh test database of the entry's kind, with every table of their entities: in-memory SQLite for `sqlite()` and an embedded Postgres (PGlite with pgvector, carried by `@relkit/testing`) for `postgres()`, so the application installs nothing and no service runs. `createTestDatabase(service, { kind: "postgres" })` opens the embedded Postgres directly. Better Auth tests run on the default `relkit/database` service through RelKit's adapter. The Drizzle test services stay beside them for now.
