# Spec Delta

## ADDED Requirements

### Requirement: Stage timings on request

`relkit dev`, `relkit check` and `relkit build` SHALL accept `--timings` and then print one line per
stage with its duration in milliseconds, in the order the stages ran, and a total from the start of the
command to readiness or exit. `--timings=json` SHALL write the same data as one JSON document. Without
the option the output SHALL be unchanged.

#### Scenario: Durations add up

- **WHEN** `relkit build --timings` finishes
- **THEN** the stage durations, with a line for time outside any stage, sum to the printed total

#### Scenario: Machine-readable timings

- **WHEN** `relkit dev --timings=json` reaches readiness
- **THEN** one JSON document lists every stage with its name and duration and can be parsed without the
  human table

### Requirement: Timings separate the stages of a start

The timings of `relkit dev` SHALL separate at least loading the CLI, the cache lookup, evaluation,
building the graph, writing the generation, starting the server, and the time each provider took to
become ready, named by its configuration entry. The evaluation line SHALL state how many files were
evaluated.

#### Scenario: A few files changed

- **WHEN** `relkit dev --timings` starts after three files changed
- **THEN** the evaluation line states the number of files evaluated

#### Scenario: A slow provider

- **WHEN** `relkit dev --timings` starts an application whose cache entry takes two seconds to connect
- **THEN** the table has a line naming that entry with a duration of about two seconds

### Requirement: An unchanged project starts from its last check

When no input of the check changed since the last successful `relkit dev`, `relkit check` or
`relkit dev --prepare` in the project, `relkit dev` SHALL reach readiness without evaluating an
application module and SHALL serve the same graph and the same responses as a start with an empty cache.
The first save after such a start SHALL be an incremental reload under the reload budget, not a full
check.

#### Scenario: Restart without changes

- **WHEN** `relkit dev` is stopped and started again with no file changed
- **THEN** the second start evaluates no application module and its first response equals the first
  start's

#### Scenario: Save after a cached start

- **WHEN** a handler is saved right after a start that used the cache
- **THEN** the next request uses the new handler within the reload budget

#### Scenario: A few files changed while the server was stopped

- **WHEN** three files change while `relkit dev` is not running and it is started again
- **THEN** only those files and their importers are evaluated before readiness

### Requirement: A start does no work twice

A `relkit dev` start SHALL load `relkit.config.ts` in one process only, SHALL NOT wait for a step that
can run beside another, and SHALL probe a candidate's liveness and readiness together.

#### Scenario: Environment files exist

- **WHEN** a project with `.env` files starts
- **THEN** reading the environment does not add its own duration to the start: it runs beside the cache
  lookup or the check

### Requirement: An unchanged build stops

When no input changed since the last successful `relkit build` and the files in `.relkit/build` match
what that build recorded, `relkit build` SHALL exit successfully without running the check, the
type-check or the bundler, and SHALL say the build is up to date. A missing or altered output file SHALL
make the build run.

#### Scenario: Build twice

- **WHEN** `relkit build` runs twice with no change between
- **THEN** the second run reports that the build is up to date and `.relkit/build` is byte-identical

#### Scenario: The output was edited

- **WHEN** a file under `.relkit/build` is changed by hand and `relkit build` runs with unchanged sources
- **THEN** the build runs and restores the output

### Requirement: A build type-checks and bundles together

When `relkit build` has to run, the type-check and the bundler SHALL run at the same time after the
check. A type error SHALL fail the build and the bundle of that run SHALL NOT become the current build.

#### Scenario: Type error during a build

- **WHEN** a build's type-check fails while its bundle succeeded
- **THEN** the command exits non-zero with the type error and `.relkit/build` is the previous build

### Requirement: Start and build budgets

For generated benchmark apps with 10, 100 and 500 functions, the time from the command's start to the
first correct response of `relkit dev`, and to a successful exit of `relkit build`, SHALL be under 1 s
when nothing changed since the last run. With three files changed since the last run it SHALL be under
1 s at 10 and 100 functions.

#### Scenario: A cached start is too slow

- **WHEN** a change makes the 100-function unchanged start exceed 1 s
- **THEN** the benchmark job reports the measured value and host as a missed budget, and the published
  benchmarks page shows the budget as not met

#### Scenario: A build after a small edit

- **WHEN** three files change in the 100-function app and `relkit build` runs
- **THEN** the build exits successfully in under 1 s on the reference container

### Requirement: Start and build times without a budget are published

A start and a build with three files changed at 500 functions, and a start and a build with an empty
cache at every size, SHALL be measured and published without a budget. The commerce example SHALL be
measured on the reference machine for the same cases as the benchmark apps.

#### Scenario: The largest app

- **WHEN** the 500-function start with three files changed takes longer than 1 s
- **THEN** the value is published and no budget is reported as missed

#### Scenario: Empty cache

- **WHEN** a start is measured after `relkit cache clear`
- **THEN** its duration is published as the empty-cache start and judged against no budget

### Requirement: Start and build budgets are judged like the reload budgets

The start and build budgets SHALL be judged on measurements in the reference container. A miss SHALL be
reported and published and SHALL NOT block a release; a regression on the CI runner SHALL fail release
readiness.

#### Scenario: The shared runner gets slower

- **WHEN** a 100-function start or build measurement on the CI runner is more than 15 percent worse than
  the same runner's value for the previous release
- **THEN** release readiness fails and names both values

#### Scenario: The smaller and larger apps

- **WHEN** a 10-function or a 500-function start or build budget is missed
- **THEN** the miss is reported and published, and does not block a release

## MODIFIED Requirements

### Requirement: Published benchmarks

Reload time, check memory, and the start and build times with nothing changed, with three files changed
and with an empty cache SHALL be measured for the three benchmark sizes for every release and published
on a public benchmarks page together with the host used, the limits of the reference container and
every run of the measurement. The page SHALL also show the start and build times of the commerce
example.

#### Scenario: Release benchmarks

- **WHEN** a release is published
- **THEN** the benchmarks page shows that release's values from the reference machine and from the
  CI runner, each with its host and the container's limits

#### Scenario: Start and build times are shown

- **WHEN** the benchmarks page is read
- **THEN** it shows, for each size, the start and the build time for an unchanged project, for three
  changed files and for an empty cache, each with its budget where one exists
