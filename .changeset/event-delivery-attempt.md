---
"relkit": patch
"@relkit/postgres": patch
---

`context.trigger.delivery.attempt` counts the tries of an event delivery: 2 on the second try, after a `retry: "later"` failure or a worker that crashed. With Postgres it stayed 1 on every try.
