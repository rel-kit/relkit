---
"relkit": minor
"@relkit/cli": minor
---

An application with no `database` publishes events and runs their ephemeral event functions in process, with nothing stored. An event that no durable function consumes needs no store. A durable event function still needs a Postgres `database` entry and is never run as ephemeral in its place.

`relkit check` fails with `RELKIT_APP_STORE_REQUIRED` for each feature without its store, naming the feature and the `defineApp` entry to add, so `relkit dev` and `relkit build` stop on it: a cache, channel or client agent's state without `cache`, a bucket without `storage`, a job without a job service or Postgres `database`, a durable event function without a Postgres `database`, a database service without `client` or `database`, and an agent without a model in `providers` or its own model. Channels and database services are now checked against their entries at check time instead of failing at start.
