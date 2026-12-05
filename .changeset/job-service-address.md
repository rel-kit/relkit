---
"@relkit/inngest": minor
"@relkit/trigger": minor
---

Breaking: `inngest()` and `trigger()` need their address and no longer fall back to `127.0.0.1`; as `providers` entries they read `INNGEST_BASE_URL` and `TRIGGER_API_URL`. Before: `RELKIT_INNGEST_BASE_URL`, `RELKIT_INNGEST_SERVE_ORIGIN` After: `INNGEST_BASE_URL`, `INNGEST_SERVE_ORIGIN`. One job service in `providers` runs every job that names no connection, and `relkit check` and startup say so when a Postgres `database` entry is beside it.
