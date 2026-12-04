---
"relkit": minor
"@relkit/cli": minor
---

An application with no `database` publishes events and runs their ephemeral event functions in process, with nothing stored. An event that no durable function consumes needs no store. A durable event function still needs a Postgres `database` entry and is never run as ephemeral in its place.
