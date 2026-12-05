---
"@relkit/cli": minor
"relkit": minor
"@relkit/testing": minor
"@relkit/postgres": minor
"@relkit/redis": minor
"create-relkit": minor
---

Breaking: the Cloudflare target, the Workers runtime and `@relkit/cloudflare` are removed, with no replacement. `relkit build --runtime` takes `bun` or `node` (`workers` is a usage error), `relkit deploy init cloudflare` is an unknown deploy target, `relkit check` no longer reads `wrangler.jsonc`, `wrangler.json` or `wrangler.toml`, and `cloudflareDeployTarget` is gone from `@relkit/cli/deploy-targets`. `relkit/runtime/workers` is removed and `RuntimeAdapterName` is `"bun" | "node"`. The diagnostic codes `RELKIT_WORKERS_PROVIDER_UNSUPPORTED` and `RELKIT_WORKERS_SQLITE_UNSUPPORTED` are removed from `relkit/diagnostics`. `relkit add cache` and `relkit add bucket` no longer offer `--provider cloudflare-kv` or `cloudflare-r2`. The generated server no longer has a function-host mode (`activateRelkitApplication({ functionHost: true })`). The Postgres backend no longer opens a connection per operation on Workers, and the Redis client keeps its `https://` (Upstash REST) transport on Bun and Node. RelKit never touches an existing `wrangler.jsonc`, Worker entry or Cloudflare workflow; delete them yourself. Before: `relkit build --runtime workers` After: `relkit docker` (run the image on a container host). Before: `import { kv, r2 } from "@relkit/cloudflare"` After: `cache: { default: redis() }` and `storage: { default: s3() }` with your R2 endpoint in `S3_ENDPOINT`.
