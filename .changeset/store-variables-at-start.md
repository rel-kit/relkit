---
"relkit": minor
"@relkit/cli": minor
"@relkit/postgres": minor
---

Breaking: a store's connection reads only its entry's variables; `RELKIT_POSTGRES_URL` no longer overrides the Postgres URL, and `postgres()` needs its URL. Before: `RELKIT_POSTGRES_URL=postgres://…` After: `DATABASE_URL=postgres://…` (or `<KEY>_DATABASE_URL` for another key). `relkit dev` and a production server check every store's variables before anything opens: a store with none set stops the start with `RELKIT_PROVIDER_ENV_MISSING`, one with some set with `RELKIT_PROVIDER_ENV_INCOMPLETE`, listing each entry and the names it reads, never values; an empty value counts as unset, and `relkit dev` adds `Run relkit docker, then docker compose up -d`. Two `storage` entries on one endpoint and bucket stop with `RELKIT_STORAGE_SHARED_BUCKET`, and two database services on one database or file with `RELKIT_DATABASE_SHARED`; jobs and events may still share the database of one database service.
