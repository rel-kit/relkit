## MODIFIED Requirements

### Requirement: Reload and memory budgets

For generated benchmark apps with 10, 100 and 500 functions, save-to-serving p95 SHALL be under 300
ms, 1 s and 2 s. For each size, `relkit check` SHALL add no more peak memory to the project's own
`tsc` than the limit the benchmarks page publishes. The budgets SHALL be judged on measurements in
the reference container. The 100-function budgets SHALL block a release.

#### Scenario: Budget is exceeded

- **WHEN** a change makes the 100-function reload p95 exceed 1 s
- **THEN** the benchmark job reports the measured value and host as a missed budget
- **AND** the published benchmarks page shows the budget as not met

#### Scenario: A release is prepared

- **WHEN** a release is prepared
- **THEN** a valid measurement from the reference machine at the release commit shows the
  100-function reload and memory budgets met, and the release is refused without it

#### Scenario: The shared runner gets slower

- **WHEN** the 100-function reload or memory on the CI runner is more than 15 percent worse than the
  same runner's value for the previous release
- **THEN** release readiness fails and names both values

#### Scenario: Budgets become blocking

- **WHEN** the CI runner meets the 100-function budgets for a release
- **THEN** the benchmark job runs without `--advisory` for those budgets from that release on, and a
  later miss fails release readiness

#### Scenario: The smaller and larger apps

- **WHEN** the 10-function or the 500-function budget is missed
- **THEN** the miss is reported and published, and does not block a release

### Requirement: Published benchmarks

Reload time and check memory for the three benchmark sizes SHALL be measured for every release and
published on a public benchmarks page together with the host used, the limits of the reference
container and every run of the measurement.

#### Scenario: Release benchmarks

- **WHEN** a release is published
- **THEN** the benchmarks page shows that release's values from the reference machine and from the
  CI runner, each with its host and the container's limits

## ADDED Requirements

### Requirement: Benchmarks run in a reference container

The development-loop benchmark SHALL run in one container definition kept in the repository, with
fixed limits for CPU, memory and disk, on the reference machine and on the CI runner. A report SHALL
record the limits as the container enforced them and the load of the host before the run. A
measurement SHALL be three runs, judged by the median of their p95 values.

#### Scenario: A limit is not enforced

- **WHEN** a run finds that the container did not enforce one of its limits
- **THEN** the report is marked invalid and the budget check refuses to judge it

#### Scenario: The host is busy

- **WHEN** the host's load is above the stated value when a run starts
- **THEN** the report is marked invalid and the budget check refuses to judge it

#### Scenario: One slow run

- **WHEN** one of the three runs has a p95 over the budget and the other two are under it
- **THEN** the budget holds, and the page shows all three values

### Requirement: The check command starts the compiler in a small process

`relkit check` SHALL NOT keep a second TypeScript program in its own process, and its evaluator
SHALL have exited before the project's `tsc` starts. A diagnostic that the project's compiler now
reports for RelKit SHALL keep its `RELKIT_*` code, its file and position and its message.

#### Scenario: A route module is wrong

- **WHEN** a route module breaks a rule that the route-module check enforces
- **THEN** `relkit check` reports the same `RELKIT_*` code at the same file and position as before
  the check moved to the project's compiler

#### Scenario: Processes during a check

- **WHEN** `relkit check` runs on the 100-function benchmark app
- **THEN** no sample of its process tree shows the evaluator and `tsc` alive together
