---
"relkit": patch
"@relkit/redis": patch
"@relkit/testing": patch
---

Realtime: a channel partition whose events have expired no longer counts towards the limit of 10,000 partitions of a profile. Before, each partition counted for ever, in Redis without an expiry, so a channel with one partition per user ended in `REALTIME_PROVIDER_OVERLOADED` after 10,000 users. The local provider and `@relkit/redis` now remove expired partitions a few at a time when an event is sent. A client that resumes a removed partition from an old checkpoint gets a gap. Partitions written by an earlier release are moved over as they are used. The realtime conformance suite of `@relkit/testing` checks this in four new cases: `expired-partitions`, `live-partition-capacity`, `dropped-partition-checkpoint` and `idle-checkpoint`.
