---
"relkit": minor
"@relkit/inngest": minor
"@relkit/postgres": patch
"@relkit/trigger": minor
"create-relkit": minor
---

Fixed: a task follows the `retry` of an error it lists in `errors`. After the upgrade, a task that throws a declared error with an explicit `retry: "never"`, which `relkit add error` writes, fails on that try and stops retrying, and `{ kind: "later", afterMs }` waits at least `afterMs` before the next try, up to the task's `maxAttempts`. Before, both were ignored. Errors without `retry`, and errors the task does not list, are retried as before. On the Local and Postgres backends, a failed run shows the declared error's own code and message instead of `RELKIT_UNEXPECTED_DEFECT`. On Inngest and Trigger.dev it still shows `INNGEST_RUN_FAILED` or `TRIGGER_RUN_FAILED`, and the error is visible in those services.
