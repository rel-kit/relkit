---
"@relkit/cli": minor
"relkit": minor
"create-relkit": minor
---

Breaking: `@relkit/effect-mq` and `effectMq()` are removed; jobs run on a Postgres `database` entry, or on a job service in `providers`. An import of the package is a type error, and `relkit check` reports it with the replacement. `relkit check` also names the replacement when an import of `@relkit/local`, `@relkit/docker`, `@relkit/aws`, `@relkit/pulumi` or `@relkit/cloudflare` fails. `create-relkit` and `relkit add` no longer know the package, and a scaffolded task is always `durable`. The diagnostic codes `RELKIT_EFFECT_MQ_RUNTIME_UNBOUND` and `RELKIT_EFFECT_MQ_WORKER_MUST_BE_REGISTERED_BEFORE_USE` and the variable name `RELKIT_EFFECT_MQ_DATABASE_URL` are removed from `relkit/diagnostics`. The Drizzle patch stays with `@relkit/drizzle`. Before: `effectMq()`, `@relkit/effect-mq` After: `database: { default: postgres() }`.
