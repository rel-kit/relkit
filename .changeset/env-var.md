---
"relkit": minor
"@relkit/cli": minor
---

`relkit/config` exports the configuration's variable builder as `envVar`; `env` is the same builder, still works, and `relkit check` reports it as `RELKIT_DEPRECATED_ENV_BUILDER`. Rule `env-var` rewrites the import and removes an `env as` alias. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#env-var)
