---
"relkit": minor
"@relkit/cli": minor
"@relkit/redis": minor
"@relkit/postgres": minor
"@relkit/s3": minor
"@relkit/langchain": minor
"@relkit/ai-sdk": patch
"@relkit/testing": minor
---

Breaking: `defineApp` takes `database`, `cache`, `storage` and `providers`, each an object of named entries whose key is the entry's name and the name its data is stored under. Before: `cache: docker(redis({ url })), realtime: redisRealtime(), "agent-state": redisAgentState(), jobs: postgresJob(), event: postgresEvent(), bucket: { assets: s3({ … }) }, model: { default: langchainModel({ … }) }, defaults: { … }` After: `cache: { default: redis() }, database: { default: postgres() }, storage: { assets: s3() }, providers: { default: langchainModel({ … }) }`. One `redis()` entry serves caches, realtime and agent state; `postgres()` replaces `postgresJob()` and `postgresEvent()` and runs jobs, schedules and durable events; `redisRealtime()`, `redisAgentState()` and `defaults` are removed. An entry without options reads its variables from its key: `default` reads `REDIS_URL`, `DATABASE_URL` and `S3_*`, another key `<KEY>_<NAME>` then the plain name. `docker()` and local providers are not entries. A removed key is a type error and a `relkit check` error that names its replacement. Several buckets may share one storage entry, so `RELKIT_BUCKET_PROFILE_DUPLICATE` is removed.
