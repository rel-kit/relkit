---
"relkit": minor
"@relkit/cli": minor
---

A task takes `job`, `defineTask({ job: { schedules, admission, client, connection } })`, which configures the job the task makes and keeps that job's name and durable ID; `relkit check` fails when a job file is also the task's default job. A job's `name` defaults to its word, the last segment of `id` or the file name, and a declared name that differs warns `RELKIT_CONVENTION_NAME`. Rule `task-job` folds a job file into its task when the job's name and id are the ones the task gives it. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#task-job)
