# development-loop Specification

## Purpose

Defines how `relkit dev` reacts to source changes: fast incremental reloads, non-blocking type errors,
safe restarts and published performance budgets.

## Requirements

### Requirement: Incremental reload

On a save that changes no configuration, provider binding, environment contract or dependency,
`relkit dev` SHALL re-evaluate only the changed modules and their dependents in a warm process and
SHALL swap the affected handlers without restarting the server.

#### Scenario: Handler body changes

- **WHEN** a developer edits a function handler and saves
- **THEN** the next request uses the new handler and the server process is unchanged

### Requirement: Type errors do not block reloads

Type-checking SHALL run in parallel with reloads. Type errors SHALL be reported as diagnostics
without blocking a reload whose changed modules evaluate and compile into a valid graph.

#### Scenario: Type error after a save

- **WHEN** a save introduces a type error but the module still evaluates
- **THEN** the reload completes and the type error appears in the CLI and Inspector diagnostics

### Requirement: Last known good on failure

When changed modules fail to evaluate or the graph becomes invalid, the previous generation SHALL keep
serving and the failure SHALL be reported with source locations.

#### Scenario: Syntax error

- **WHEN** a save introduces a syntax error
- **THEN** requests keep using the previous handlers and the CLI shows the error's location

### Requirement: Full restart on configuration changes

Changes to `relkit.config.ts`, provider bindings, environment contracts or installed dependencies
SHALL trigger a full blue/green restart with the existing readiness checks.

#### Scenario: Provider binding changes

- **WHEN** the cache provider binding changes
- **THEN** a new server generation starts, becomes ready and replaces the old one

### Requirement: No production bundling in development

`relkit dev` SHALL NOT run the production bundler on a save.

#### Scenario: Save during development

- **WHEN** a handler is saved
- **THEN** no production bundle is written

### Requirement: Reload and memory budgets

For generated benchmark apps with 10, 100 and 500 functions, save-to-serving p95 SHALL be under 300
ms, 1 s and 2 s. For each size, `relkit check` SHALL add no more peak memory to the project's own
`tsc` than the limit the benchmarks page publishes. The budgets SHALL be judged on measurements in
the reference container. A miss SHALL be reported and published, and SHALL NOT block a release; a
regression on the CI runner SHALL fail release readiness.

#### Scenario: Budget is exceeded

- **WHEN** a change makes the 100-function reload p95 exceed 1 s
- **THEN** the benchmark job reports the measured value and host as a missed budget
- **AND** the published benchmarks page shows the budget as not met

#### Scenario: A release is prepared

- **WHEN** a release is prepared
- **THEN** it needs no new measurement from the reference machine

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

### Requirement: Fast first start without preparation

The first `relkit dev` start of a generated template SHALL reach its first successful response within
the release-readiness startup budget without a separate preparation step.

#### Scenario: First start after creation

- **WHEN** a developer starts the dev server right after creating a project
- **THEN** the first response arrives within the startup budget without running
  `relkit dev --prepare`

### Requirement: Compile failures are reported as compile failures

When a changed file fails to parse or load, the development server SHALL report the failure with its file and line as soon as the candidate fails, SHALL NOT wait for a health timeout, and SHALL start the next rebuild as soon as a later change arrives.

#### Scenario: Syntax error then a fix

- **WHEN** a file is saved with a syntax error and corrected two seconds later
- **THEN** the syntax error is reported within the reload budget with file and line, and the corrected version is serving within the reload budget of the second save

### Requirement: The development worker listens where the developer asked

The development worker SHALL bind to the same host as the development server's public listener.

#### Scenario: Default development start

- **WHEN** `relkit dev` runs with the default host
- **THEN** no listener of the development server is bound to a non-loopback address

### Requirement: Stopping is not an error

Stopping a command with an interrupt or termination signal SHALL exit with the conventional status and SHALL NOT print an error diagnostic in human output.

#### Scenario: Ctrl+C on the development server

- **WHEN** the developer presses Ctrl+C
- **THEN** the output ends with a neutral stop line and the exit status is 130

### Requirement: The development server judges origins against the address the client used

Behind the development proxy, the worker SHALL see the authority the client connected to on every supported runtime, for HTTP requests and for WebSocket connections, so same-origin checks compare a request's `Origin` with the public address. The worker SHALL NOT take that authority from a forwarding header a client can send.

#### Scenario: Same-origin POST on Node

- **WHEN** `relkit dev` runs on Node and a `POST` arrives whose `Origin` equals the server's public origin
- **THEN** the request is served, and a `POST` from another origin answers 403 `origin-denied`

#### Scenario: Same-origin WebSocket on Node

- **WHEN** `relkit dev` runs on Node and a WebSocket opens with an `Origin` equal to the server's public origin
- **THEN** the connection is accepted, and one from another origin is refused

#### Scenario: Forged forwarding headers

- **WHEN** a request carries `X-Forwarded-Host` or `Forwarded` naming another host
- **THEN** the origin verdict is the same as without them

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
become ready, named by its configuration entry.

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
when nothing changed since the last run.

#### Scenario: A cached start is too slow

- **WHEN** a change makes the 100-function unchanged start exceed 1 s
- **THEN** the benchmark job reports the measured value and host as a missed budget, and the published
  benchmarks page shows the budget as not met

### Requirement: Start and build times without a budget are published

A start and a build with three files changed, and a start and a build with an empty cache, SHALL be
measured and published without a budget at every size. The commerce example SHALL be
measured on the reference machine for the same cases as the benchmark apps.

#### Scenario: Three files changed

- **WHEN** a start with three files changed takes longer than 1 s at any size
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

### Requirement: A failed start or reload reports the application's error

When the application fails while starting or reloading, the development server SHALL report the
application's own error with its code, file and line at error level. It SHALL NOT print the
application's error output at warning level, SHALL NOT print lines of RelKit's source, and SHALL NOT
report the failure as `RELKIT_INTERNAL_ERROR` when the application's error is known. The error SHALL
be printed before the application's own output. A failed first check SHALL list its findings as
findings, not as one block of text. A watcher failure and a crash of the reload worker SHALL each
carry a code. Type errors in watch mode SHALL use the same layout as `relkit check`.

#### Scenario: A mistake in the application stops the first start

- **WHEN** `relkit dev` starts an application that throws while it loads
- **THEN** one error names the mistake, its file and line, and the last line says the application did not start

#### Scenario: A type error after a save

- **WHEN** a saved file has a type error while `relkit dev` runs
- **THEN** the error prints in the layout `relkit check` uses for the same error

#### Scenario: The first check fails

- **WHEN** `relkit dev` starts in a project with two compiler errors
- **THEN** both are printed as findings with their locations, and `--json` lists them as causes

#### Scenario: The application exits while serving

- **WHEN** the application exits on its own after `relkit dev` reported it ready
- **THEN** the reason is printed as an error before the shutdown line, and the command exits non-zero

#### Scenario: A long output before the error

- **WHEN** the application prints more than the retained amount of output and then throws while starting
- **THEN** the error is still shown, first, followed by the end of the application's output
