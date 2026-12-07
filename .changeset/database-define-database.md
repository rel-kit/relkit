---
"relkit": minor
---

`relkit/database` gains `defineDatabase({ entities, connection, default, id, extend })`. The service opens lazily from the `database` entry it selects, by `connection` or the selection rule, and opens nothing during `relkit check`; a service without an entry fails the check with `RELKIT_APP_STORE_REQUIRED`. `client`, `dispose`, `schema`, `models` and `overrides` are type errors that name what replaced them. `relkit/database/server` holds `activateDatabaseService` and `databaseEntryConnection` for the server and RelKit's own packages.
