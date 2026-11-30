---
"@relkit/client": patch
"@relkit/testing": minor
---

Tests now cover what the realtime specification requires of the React hooks: their types follow the generated channel registry, and a change of identity aborts a subscription and ignores the frames still sent for the previous identity.

`@relkit/testing`'s realtime conformance suite has eight more cases, run by every provider: an operation ID reused for other content fails (`idempotency-conflict`); a checkpoint of another session, of an earlier provider epoch or past its retention is a gap (`foreign-session-checkpoint`, `provider-reset-checkpoint`, `expired-retention`); an event appended while a subscriber moves from replay to the live tail is read once (`replay-handoff`); a lease that is not renewed expires, two connections of one member are one member, and a presence read changes nothing (`presence-expiry`, `presence-one-member`, `presence-read-only`).
