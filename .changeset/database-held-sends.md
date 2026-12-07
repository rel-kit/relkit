---
"relkit": minor
"@relkit/cli": minor
---

A publish or job trigger made in a handler that writes per invocation is held until the writes commit: sent in order after the commit, dropped on a rollback, at most once. A held trigger returns its run id at once, a UUIDv7 that is also the job service's idempotency key; a send that fails after the commit logs `RELKIT_DB_HELD_SEND_FAILED` with the id.
