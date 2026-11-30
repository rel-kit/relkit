---
"@relkit/redis": minor
---

The Redis realtime provider stores each partition's retained events in a Redis stream of its own, with presence leases, idempotency receipts and counters under their own keys (layout version 3, `REALTIME_LAYOUT_VERSION`). An append runs one script on the keys of its partition, so its cost no longer grows with everything the profile retains, appends to different partitions never retry against each other, and receipts expire with their 24-hour window instead of accumulating.

Upgrading: state written by the previous layout (one JSON value under `relkit:realtime:<profile>`) is not read. The provider starts with a new epoch, so a subscriber holding an old checkpoint receives a `provider-reset` gap and recovers as after any provider reset, and an uncertain publish looked up by its idempotency key reports `state-lost`. Delete the old `relkit:realtime:*` keys once every instance runs the new version. The package-internal `createRedisRealtimeStore` and `RedisRealtimeStore` are removed; agent state keeps its store.
