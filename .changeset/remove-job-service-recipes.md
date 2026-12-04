---
"@relkit/inngest": minor
"@relkit/trigger": minor
"@relkit/effect-mq": minor
---

Breaking: the Docker recipes of the job services are removed with `docker()`: the `@relkit/inngest/local-recipe`, `@relkit/trigger/local-recipe` and `@relkit/effect-mq/local-recipe` exports and `inngestLocalRecipe`, `triggerLocalRecipe` and `effectMqLocalRecipe` are gone, and the adapters no longer carry a `localRecipe`. The Inngest and Trigger.dev adapters stay: run the service's own development server and set its variables, such as `INNGEST_BASE_URL`. Before: `jobs: docker(inngest())` After: `providers: { inngest: inngest() }`, with `INNGEST_BASE_URL`.
