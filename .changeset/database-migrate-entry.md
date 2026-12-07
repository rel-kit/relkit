---
"relkit": patch
"@relkit/cli": patch
---

`relkit build` writes the migrate entry `server/migrate.js` beside the server: `node server/migrate.js` (or `bun`) applies the pending migrations of every `relkit/database` service from the production install, without the CLI, with the codes, JSON result and exits of `relkit db migrate up`, under RelKit's advisory lock on Postgres. The start entry `server/start.js` now applies the pending migrations of every `sqlite()` entry, default or not, before it starts the server; it applies nothing on a Postgres entry, and the `Dockerfile` of `relkit docker` is unchanged.
