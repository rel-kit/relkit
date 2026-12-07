---
"@relkit/cli": minor
"create-relkit": patch
---

`relkit docker` also writes the development services of the application's stores: a `compose.yaml` with the pgvector image on Postgres 16 for a Postgres `database` entry, Redis for a `cache` entry and MinIO for `storage` entries (one bucket folder per entry), each bound to loopback with a healthcheck, so `docker compose up -d --wait` returns with every store usable. Their values go to `.env.local`; a name it already holds is never changed. An application without such a store gets no `compose.yaml`, and a `compose.yaml` that differs is left as it is while the command prints the services and variables to add. The `agent`, `fullstack` and `tasks` templates ship the generated files.
