---
"@relkit/cli": patch
---

`relkit dev` accepts `telemetry.database` (`statements`, `slowQueryMs`, `maxStatementsPerSpan`, `longTransactionMs`) in `defineApp`. Before, the dev telemetry check rejected the key and `relkit dev` stopped with `RELKIT_INTERNAL_ERROR: Expected no excess property at ["database"]`.
