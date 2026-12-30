---
"relkit": patch
"@relkit/cli": patch
"@relkit/postgres": patch
"@relkit/redis": patch
"@relkit/mongodb": patch
"@relkit/otlp": patch
"@relkit/ai-sdk": patch
---

Fixed: a job attempt or event delivery that fails writes one error record, in production with its code and IDs only. A database that is down is one line with its address for each worker, not one a second. A failure of a provider, an exporter, an agent run or a held send names its cause. A migration that waits for the MongoDB lock of another run says so with `RELKIT_DB_MIGRATION_LOCKED`.
