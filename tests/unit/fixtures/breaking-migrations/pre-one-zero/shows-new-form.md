---
"relkit": minor
---

Breaking: `defineApp` takes `cache` entries. Before: `realtime: redisRealtime()` After: `cache: { default: redis() }`.
