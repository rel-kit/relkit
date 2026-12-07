---
"create-relkit": minor
"@relkit/cli": minor
---

Breaking: `create --jobs` and its Docker choices are removed; the `tasks` template runs jobs on `database: { default: postgres() }`, and the `agent` and `fullstack` templates keep channels and agent threads in `cache: { default: redis() }`. Each of the three ships a `compose.yaml` and its `.env.local`. Before: `create --template tasks --jobs inngest-docker` After: `create --template tasks`, then `docker compose up -d`. `relkit add` writes the new entries, reuses an existing one and lists their variables blank in `.env.example`.
