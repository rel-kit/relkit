---
"relkit": patch
"@relkit/redis": patch
"@relkit/testing": patch
---

Realtime: a subscriber of a channel partition that has no events yet no longer loses the first one. When another channel published in between, the local provider and `@relkit/redis` answered the subscriber's checkpoint as an `expired` gap. A checkpoint is now `expired` only when its own partition removed an event after it. The realtime conformance suite of `@relkit/testing` checks this in two new cases, `other-channel-events` and `trimmed-history`.
