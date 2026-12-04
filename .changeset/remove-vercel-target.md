---
"@relkit/cli": minor
"relkit": minor
---

Breaking: the Vercel target is removed, with no replacement. `relkit build` no longer takes `--target` (passing it is an unknown-option usage error), `relkit deploy init vercel` is an unknown deploy target, `relkit check` no longer reports realtime channels in a project with `vercel.json`, and `vercelDeployTarget` is gone from `@relkit/cli/deploy-targets`. The diagnostic codes `RELKIT_VERCEL_CRONS_OUT_OF_DATE`, `RELKIT_VERCEL_LOCAL_DURABLE_STATE` and `RELKIT_VERCEL_REALTIME_PROVIDER_REQUIRED` are removed from `relkit/diagnostics`. RelKit never touches an existing `vercel.json`, `api/relkit.mjs` or Vercel workflow; delete them yourself. Before: `relkit build --target vercel` After: `relkit docker` (Vercel functions are removed with no replacement; run the image on a container host).
