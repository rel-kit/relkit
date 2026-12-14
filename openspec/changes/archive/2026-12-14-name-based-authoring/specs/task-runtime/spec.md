# Spec Delta

## ADDED Requirements

### Requirement: A job names its task

`defineJob` SHALL accept its task as a task's name. A name of another kind SHALL be rejected by the type
and by descriptor validation. Every rule of the job's durable identity SHALL be unchanged.

#### Scenario: A job by name

- **WHEN** a job that declared `name: "exportOrders"` and `id: "orders.export-orders"` beside an
  imported task now declares `task: "orders.exportOrders"`
- **THEN** it binds the same task, with the same durable routing, as when it imported the task

#### Scenario: A function name

- **WHEN** `task` holds the name of a function
- **THEN** type-checking and descriptor validation reject the declaration with its source

### Requirement: A job's name defaults to its word

A job that declares no `name` SHALL take its word as its name, and that SHALL count as the declared name
TJ-044 requires, under every rule of TJ-044: grammar, the reserved set and uniqueness across the
application. The browser client SHALL keep using the job's `name`.

#### Scenario: A second job for a task

- **WHEN** `jobs/nightly-export.job.ts` exports `nightlyExport = defineJob({ task: "orders.exportOrders" })`
- **THEN** the job's name is `nightlyExport` and the browser client reaches it at `jobs.nightlyExport`

#### Scenario: Two services use one word

- **WHEN** two services each have `jobs/cleanup.job.ts` with no `name`
- **THEN** the check fails as for any two jobs with one name, and says to declare `name` on one

### Requirement: A task can configure its implicit job

`defineTask` SHALL accept `job` with `schedules`, `client`, `admission` and `connection`, which configure
the implicit job that an unbound task receives. A task with `job` SHALL need no job file. A task that
has `job` and is also the default binding of an explicit job SHALL fail the check.

#### Scenario: A schedule on the task

- **WHEN** a task declares `job: { schedules: [{ id: "dailyCleanup", cron: "0 0 * * *" }] }` and no job
  file binds it
- **THEN** the schedule submits the task's implicit job, with the name and durable ID that job has
  without the option

#### Scenario: Moving a schedule from a job file

- **WHEN** `relkit migrate` folds a job file with one schedule into its task
- **THEN** the job's name, durable ID and schedule IDs are unchanged, so existing runs and schedules keep
  their routing

#### Scenario: Both are declared

- **WHEN** a task has `job` and an explicit job is its designated default
- **THEN** `relkit check` fails and names both sources

#### Scenario: Several jobs for one task

- **WHEN** two job files bind one task
- **THEN** both work as before, and `defineJob` is not deprecated

### Requirement: Schedule IDs are camelCase

A schedule's `id` SHALL be camelCase. An `id` with `-`, `_` or `.` SHALL keep working as written and
SHALL be reported as `RELKIT_ID_FORMAT`, at the level of `check.idFormat`. `relkit migrate` SHALL NOT
rewrite a schedule's `id`, because the schedule's durable routing is keyed by it.

#### Scenario: A hyphenated schedule ID

- **WHEN** a schedule keeps `id: "daily-cleanup"`
- **THEN** it submits as before, and `relkit check` reports `RELKIT_ID_FORMAT` and says that the
  schedule is keyed by that ID
