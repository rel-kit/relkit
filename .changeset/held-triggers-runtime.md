---
"relkit": minor
"@relkit/cli": minor
"@relkit/inngest": minor
"@relkit/trigger": minor
---

Inside a database invocation, every trigger is held until the commit: `context.jobs` and a task's or job's own `trigger` alike, through the new `holdSubmission` option of `createJobsRuntime`. The input is validated at once; the handler gets a `RunHandle` whose `runId` is a UUIDv7, sent to the job service as `NativeSubmission.runId` and as the idempotency key. Inngest names the event with it; Trigger.dev takes it as the idempotency key and the `relkitRunId` metadata. Each held publish or trigger is recorded as `sent`, `dropped` or `failed`, and a nested call's held sends move to its caller when it commits and are dropped when it rolls back.
