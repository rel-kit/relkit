---
"@relkit/postgres": minor
---

Add `outbox(database)` at the root of `@relkit/postgres`: it publishes a durable event through a `relkit/database` context's `query`, so inside a function the event is written in the invocation's transaction and a rollback leaves no event. The Drizzle outbox of `@relkit/postgres/drizzle` stays until that export is removed.
