# Design

## Context

The 1.0 criteria are on the versioning page: Core is implemented, documented and tested on Bun, Node 22 and Node 24; the creation canary is green; the Railway newcomer test passes; and the metrics targets are met. The metrics targets are that `create` succeeds for every template, a newcomer reaches a first route in under 5 minutes, the HTTP suite passes on Bun and Node, a save is serving again in under 1 second at p95 for a 100-function app, and `relkit check` peak memory is at or below `tsc`. This change is about the last two targets and about the first criterion.

What was read before this design was written:

- **The budgets.** `scripts/dev-loop-benchmark/budgets.ts` holds six: reload p95 under 300 ms, 1 s and 2 s, and check memory at most 1, 1 and 1.5 times `tsc`, for apps with 10, 100 and 500 functions. The 1.0 criteria name only the two for 100 functions. `scripts/check-dev-loop-budgets.ts` judges a report against them, and the release-readiness job runs it with `--advisory`, so a miss is a warning. The specification says the job blocks again once the CI runner meets every budget.
- **Reload, measured.** `bun scripts/benchmark-dev-loop.ts` takes the p95 of 20 saves.

  | Host                                   | Date       | 10 functions | 100 functions | 500 functions |
  | -------------------------------------- | ---------- | ------------ | ------------- | ------------- |
  | M1 Pro, other sessions running         | 2026-11-06 | 337 to 506   | 691 to 767    | 2277 to 2686  |
  | GitHub `ubuntu-24.04`, 4 cores (0.9.0) | 2026-11-06 | 1083         | 1890          | 6235          |
  | GitHub, weekly metrics report          | 2026-11-23 | not read     | 2415          | not read      |

  The lead review plan recorded where a save's time went and fixed fourteen costs; reload at 100 functions fell from 1255 ms to about 720 ms on the Mac. It also recorded what is left: at 10 functions the fixed costs (the watcher's 75 ms quiet window, a warm check of about 100 ms, about 60 ms in the server, one poll interval); at 500 functions about 1.5 s of warm check over about twenty whole-graph stages, which needs incremental compilation.

- **Memory, measured.** Peak memory is the largest summed resident set of the command and every process it starts, sampled every 20 ms. `relkit check` is charged for the CLI process, the evaluator child, the project's own `tsc` process tree, which is the denominator itself, and a TypeScript program inside the CLI for the route-module and event-source checks. `relkit --version` alone peaks at 208 MiB. That in-process program adds 430 MiB at 10 functions and 740 MiB at 500. The plan left three options: (a) express those two checks as generated type assertions that the project's compiler reports, and drop the program; (b) run discovery, evaluation and normalization in a child that exits before `tsc` starts, leaving a parent of about 200 MiB beside `tsc`, an estimated 1.3 times at 500 functions together with (a); (c) restate the budgets as what RelKit adds beyond the project's compiler.
- **The measurement is not stable.** The same benchmark gave `tsc` a peak of 505 MiB at 10 functions on 2026-11-04 and 168 to 225 MiB on 2026-11-06, and the Mac runs were taken with a load average of 5 to 10. The benchmarks page shows the run of 2026-11-04 from a committed file; release readiness builds the page from its own report only inside its own job.
- **Coverage.** The runtime matrix of `checks.yml` runs the runtime adapter tests, the `api` template's HTTP suite against its production build, and the Redis, Sentry and SQLite conformance suites on Bun 1.3.10, Node 22 and Node 24. `test:packages`, `test:integration`, `test:runtime-rpc` and `test:restart` run in no workflow. Most package test files use `bun:test`, which does not run on Node. `runtime-portability` requires CI to run "the HTTP and integration suites on every Tier 1 runtime for each pull request". The maturity table has 23 Core features, and 29 after the other two changes.

## Goals and non-goals

**Goals**

- Each 1.0 criterion has one defined measurement, and the versioning page shows whether it is met.
- The reload and memory criteria for the 100-function app are met.
- Every Core feature is exercised on Bun, Node 22 and Node 24 by a test that CI runs.

**Non-goals**

- The 10- and 500-function budgets. They stay measured and advisory. Incremental compilation is its own change after 1.0.
- A shorter quiet window for the file watcher. It trades against editors that write a file twice.
- Paid CI runners.
- The outside-contributions metric, whose target applies after launch.
- Tier 2 runtimes. Cloudflare Workers keeps its nightly run.

## Decisions

### D1: The benchmark runs in a container with fixed limits

The reload and memory budgets are judged only on runs inside one container definition, kept in the repository:

| Limit  | Proposed value                                  | How it is enforced                             |
| ------ | ----------------------------------------------- | ---------------------------------------------- |
| CPU    | 4 CPUs, pinned to four cores                    | `--cpus` and `--cpuset-cpus`                   |
| Memory | 8 GiB, no swap                                  | `--memory` and an equal `--memory-swap`        |
| Disk   | a volume inside the container, 100 MB/s         | a named volume with read and write rate limits |
| Image  | Linux, Bun 1.3.10 and Node 24 at fixed versions | one image built from a file in the repository  |

- The benchmark apps are generated on the container's own volume. A directory mounted from a macOS host is slower and has different file-watching behaviour, so it is never used.
- The values are proposals. Task 1.3 fixes them at what both the reference machine and the GitHub runner can enforce, and the owner approves them. The GitHub runner has 4 cores and 16 GiB, so the proposed limits fit.
- A run reads the limits back from the container's control group and writes them into the report. A run whose limits were not enforced is invalid.
- A run records the host's load before it starts. Above a stated load it is invalid, because a fixed CPU share on a busy host is still slower.
- A measurement is three runs. The budget holds when the median of the three p95 values is under the limit; all three are published.

The container makes CPU count, memory and disk equal. It does not make the two hosts equally fast: an M1 core and a shared cloud core differ, and a shared runner has neighbours. The report therefore always names the host, and D2 says how each host's result is used.

- **Alternative:** a paid larger runner. Rejected by an earlier change (`separate-release-readiness-performance`), which ruled out paid infrastructure.
- **Alternative:** judge the native Mac run. Rejected: its numbers depend on what else the machine is doing, and it is not the system most deployments run on.

### D2: Both hosts report against the same budgets; the reference machine decides, the runner guards

The owner decided that the reference machine decides and the GitHub runner guards:

- **The reference machine decides whether a criterion is met.** A release needs a valid container measurement from it, at the release commit, in which the 100-function budgets hold. The report is committed with the release pull request, and the release checklist names the step.
- **The GitHub runner runs the same container on every release-readiness run** and does two things. It fails when the 100-function reload or memory is more than 15 percent worse than the same runner's value for the previous release. And it reports each budget as met or not met.
- **When the GitHub run meets the 100-function budgets for a release, it starts to block on them too,** which is the specification's existing rule for the budgets becoming blocking.

Until then the versioning page shows both results side by side, so a reader sees that the criterion is met on the reference machine and what the shared runner measured.

### D3: The rise on the runner is traced before anything is optimized

The runner measured 1890 ms on 2026-11-06 and 2415 ms on 2026-11-23, with the audit fixes merged in between. Task 1.2 measures both commits in the container on the reference machine. A real regression is found by bisecting and fixed first; noise is recorded as the runner's spread and sets the tolerance of D2.

### D4: Reload at 100 functions

If the container measurement meets the budget after D3, nothing more is changed. If it does not, a save is profiled in the container as the lead review plan profiled it on the Mac, and each cost is fixed in a commit that states its measured effect. The two candidates that plan left open apply here too: the cost of development observability for each request the benchmark polls with, and the IPC transfer of generated outputs.

If the budget cannot be met in the container without incremental compilation, that is a finding for the owner: bring incremental compilation into this change, or change the reference limits. It is not decided here.

### D5: `relkit check` drops its second TypeScript program and starts `tsc` in a small parent

- **Generated type assertions.** The route-module and event-source checks become assertions in a generated declaration file that the project's own `tsc` run reports. `relkit check` maps each compiler error on an assertion back to the diagnostic it replaces. A developer sees the same `RELKIT_*` code, the same file and position, and the same message; the codes are part of the public interface.
- **The evaluator exits first.** Discovery, evaluation and normalization run in a child that writes its result and exits before `tsc` starts, so the two peaks do not add up.
- **Then the criterion is restated.** The budget becomes the peak memory `relkit check` adds on top of the project's `tsc`, in MiB, for each size. The figure for 100 functions is taken from the container measurement after the two changes above, with a margin for the spread between runs, and is approved by the owner. The ratio is still published.

- **Alternative:** restate only. Rejected by the owner: memory use would stay as it is.
- **Alternative:** keep 1 times `tsc`. Rejected by the owner: no process can run the project's compiler and use less memory than it.

### D6: What "tested on a Tier 1 runtime" means for a feature

- **A runtime feature** (functions, services, routes, schemas, env and config, events, jobs and schedules, cache, buckets, Drizzle, Better Auth, telemetry, agent declarations and tools, and after the other changes realtime and agents) is tested on a runtime when a test exercises it through an application that is built and served on that runtime.
- **A provider** is tested on a runtime when its conformance suite runs on it, as the Redis provider's does.
- **A tool** (the CLI, `create-relkit`, `relkit mcp`, the Inspector, `@relkit/testing`, the typed client) is tested on a runtime when its commands or its library run under that runtime: the CLI and creation under Node without Bun, the Inspector started from either, the client and the testing package imported under each.
- **A deploy target** is tested by its container image or its newcomer test for each runtime it offers.

A table beside the maturity table, `scripts/maturity-coverage.ts`, maps each Core feature to its tests for Bun, Node 22 and Node 24. A repository check fails when a Core feature has no test for a runtime, when a listed test file does not exist, or when a listed test is in no workflow. The maturity page links the table.

### D7: One Core application, served on each runtime

Most package tests use `bun:test` and cannot run on Node, and porting them would rewrite tests that pass. The runtime matrix already has the right mechanism: `scripts/runtime-http-suite.ts` builds the `api` template for a runtime and runs its HTTP tests against the production build. This change gives the mechanism a second application, a fixture that uses every Core runtime feature, with one test file per feature that the coverage table lists. Provider conformance modules follow the Redis pattern. The baseline decides whether the commerce example can be that application or a fixture under `tests/` is clearer.

### D8: A pull request runs what it changes; a nightly run runs everything

- **Pull requests:** the `runtime-features` job, which the other two changes create, runs the tests of the features whose paths a pull request touches, on all three legs. A change to the engine, the compiler or the runtime adapters counts as touching every feature.
- **Nightly:** a workflow on `main` runs every listed test on all three legs and opens or updates one issue on failure, as the creation canary does.
- **Releases:** the release workflow requires the latest nightly run on the release commit, or on an ancestor with no later change to a Core path, to be green.
- The eight-minute limit for a leg, set by the other two changes, still holds for the pull-request job. The nightly run has no limit of its own.

### D9: The pages report the criteria

- The versioning page gets a generated block: each 1.0 criterion, its current value, the host, the date and met or not met. It is built from the metrics report and the coverage check, and refreshed by the pull request that `measure-core-and-promote-realtime` adds for the metrics page. If that change has not landed, this one adds the pull request.
- The benchmarks page shows the container's limits, the reference machine's three runs and the GitHub runner's, and no longer renders a native local run.
- The metrics targets in `scripts/metrics` take the restated memory target and name the reference container.

## Risks

- **The container measurement on the reference machine is slower than the native one.** Docker on macOS runs a Linux virtual machine. The 690 to 767 ms were native; the first container run may miss the budget. D4 covers what follows, and the owner decides if only incremental compilation can close the gap.
- **Disk limits cannot be enforced on one of the hosts.** Task 1.3 tests it before the limits are fixed. If a rate limit cannot be enforced on both, the disk is specified as an in-memory volume of a fixed size instead, and the page says so.
- **Generated type assertions change what a developer sees.** D5 requires the same code, position and message, with a test per diagnostic written before the checks are moved.
- **The number of missing Core tests is unknown.** The baseline counts them before the tests are written. If the count makes this change too large, the coverage part is split into its own change so that the reload and memory criteria are not held.
- **A release waits for a manual measurement.** D2 makes one container run on the reference machine a release step. It takes a quiet machine for the length of three benchmark runs.

## Decisions by the owner (2026-11-29)

1. **The reference environment** is a local container with fixed CPU, memory and disk, and the same container runs on GitHub CI (D1, D2).
2. **Memory:** reduce first, then restate the criterion as what RelKit adds on top of `tsc` (D5).
3. **Sizes:** the change covers the 100-function budgets only (non-goals).
4. **Core tests:** changed features on a pull request, everything nightly (D8).
5. **Which host decides:** the reference machine. A valid container run from it decides whether the reload and memory criteria are met. The GitHub runner guards against regressions and starts to block on the budgets once it meets them (D2).

## Decisions of phase 2, the reference container

Decided by the lead under the owner's delegation, 2026-12-02, to revisit.

1. **Definition.** `scripts/dev-loop-benchmark/Dockerfile`: Node 24.11.1 on Debian bookworm, pinned by the digest of its multi-platform index, with Bun 1.3.10. `bun scripts/benchmark-dev-loop.ts --container` builds it, copies the checkout's tracked files as they are on disk onto a named volume (so uncommitted changes to tracked files can be measured; the report's subject says so, and untracked files are left out), installs and builds there with the CPU and memory limits, and runs each measurement in a container with every limit. Install and build run without the disk limit, which only the measurement needs. The disk device is found from the volume's own mount inside a container, so it needs no privileged container.
2. **A limit is enforced** when the measuring container reads it back from its own control group: `cpu.max`, `cpuset.cpus.effective` and the CPUs `nproc` offers, `memory.max` below the kernel's `MemTotal`, `memory.swap.max` of 0, and an `io.max` line with both rates for the disk under the checkout. Anything else makes the run invalid.
3. **The host is too busy** when, before a run, the 1-minute load average divided by the CPUs is above 0.5 on the machine or on the kernel that runs the containers (Docker's VM on macOS); a run waits up to 10 minutes for both to fall, so the decay of the previous run's own load does not invalidate it. A quiet start is not enough, because a job can start during the run: another project's Rust build on the reference machine made a run twice as slow. So the host is also too busy when, during the run, other work used more than 0.2 CPUs per CPU of the machine on average (the machine's busy CPU time minus the container's own, read from its control group), or the machine swapped out more than 256 MiB. Quiet runs measured 0.01 to 0.05 CPUs of other work on GitHub runners (limit 0.8) and 0.66 to 1.42 on the reference machine (limit 2.0); a disturbed run measured 3.11.
4. **A measurement** is three runs. The report (version 2) keeps every run with its readback and load, and its top-level sizes are the median over the runs of each value, so the benchmarks page and the metrics read it as before. The budget check recomputes validity and the medians from the runs and does not trust stored verdicts; it refuses a report that is not a valid container measurement, also with `--advisory`.
5. **Memory is sampled without pauses, from warm caches.** The sampler runs on an interval timer and records its longest gap; a run with a gap above 1 second is invalid. Bun's runtime transpiler cache and Node's compile cache are kept on the benchmark's volume and warmed by one short run while the volume is prepared, so every measured run starts as warm as a developer's machine.
6. **"The same runner's value for the previous release" (D2)** is measured in the same job: the release-readiness job builds the previous release (the highest `v*` tag in the commit's history that does not point at it) on a second volume, with the commit's benchmark scripts, and alternates three runs of each with the same sizes and procedure. Phase 1 found that the runner label lands on seven CPU models that differ by a factor of 1.7, so a value stored from an earlier run is not comparable. The check fails when the median reload p95 or the median `relkit check` peak at 100 functions is more than 15 percent above the release's, and refuses to compare reports from different CPUs.

## Decisions of phase 3, reload at 100 functions

Decided by the owner, 2026-12-02: the 1000 ms budget is judged on the reference machine in the container (D2). The GitHub runner stays the same-runner regression check against the previous release (2.5), not the budget's judge.

1. **The stale type-check restart** (the regression of 1.2) is kept for a file saved only during the checker's first pass, and deferred until no pass has run for 2 seconds. A file saved again after that pass is left to the running checker. The checker starts once in the benchmark, as at `0.9.0`. Decided by the lead under the owner's delegation, 2026-12-02, to revisit.
2. **On the GitHub runner reload at 100 functions stays above 1000 ms** (median p95 1056 to 1708 ms by CPU model after the fix). The profile of 3.3 (`evidence/report.md`) puts about 60 percent of a save in work over the whole graph; without incremental compilation under 10 percent can be removed. These are findings; the runner does not judge the budget.
3. **On the quiet reference machine the median p95 at 100 functions is 1038 ms** (runs 956, 1067 and 1038 ms), 3.8 percent above the budget; a measurement taken beside the other project's Rust build (1052 ms) is kept but does not judge. Task 3.3 stopped at the profile; open question 4 asked the owner.
4. **Per-content caching closes the gap.** Decided by the owner, 2026-12-02: the gap is closed by caching per-content work in normalization, not by incremental compilation; no source facts are carried across checks and no partial graph is built. The JSON validation of each schema snapshot is cached by the evaluator's content hash and the direction (−27 ms per check). On the quiet reference machine the median p95 at 100 functions is then 931 ms (runs 1065, 885 and 931 ms), under the budget.

## Decisions of phase 4, check memory

Decided by the lead under the owner's delegation, 2026-12-02, to revisit.

1. **Probes instead of one declaration file.** Route-module rules are type-level lines over `typeof import(...)`. Event-source rules ask about expressions inside functions, which a declaration file cannot name, so `tsc` checks a copy of such a file with probe calls in it. The probe files exist only during a check.
2. **Three processes in a row under a starter** that loads nothing of the CLI (about 30 MiB), instead of a full CLI parent of about 200 MiB (D5). The CLI starts twice. Only `relkit check` is staged; build and deploy check in their own process.
3. **The in-process program stays where it is the only one:** prepared checks, whose journal must see every file, and projects that install no compiler.
4. **When `tsc` stops before checking types** (a configuration or syntax error), RelKit's type diagnostics are not evaluated either and appear once it is fixed. Building a program for that case would bring back what D5 removes.
5. **Release readiness blocks on the 100-function memory budget.** Reload at 100 functions stays advisory there (`--advisory reload-p95`), because the owner gave its judgement to the reference machine (phase 3); the budget check blocks on both when it judges the reference report.

## Decisions of phase 5, Core features on every Tier 1 runtime

Decided by the lead under the owner's delegation, 2026-12-02, to revisit.

1. **The Core application is a fixture, `tests/core-app`,** a workspace package, and not the commerce example: commerce selects Labs providers (Inngest, Pulumi and AWS, Sentry, OTLP) that cannot be served without accounts. Events, jobs, realtime and agent state use the local providers. The scheduled job uses Postgres, because the local jobs provider does not offer schedules, and the cache and the bucket use Redis and S3 (MinIO), because no local cache or bucket can be selected by an application. The three services start in Docker. The CLI that migrates and builds the application runs on the runtime under test, and its tests run on it too.
2. **The coverage table accepts a test only where a nightly workflow runs it** on the runtime it is listed for, and a pull-request workflow alone does not count. A job without a runtime matrix (a container image, a deployment) starts the runtime itself and counts for each.
3. **Only a deploy target may leave a runtime out,** with the reason in the table. Docker and Railway offer no Node 22: the generated Node image is Node 24. Vercel offers no Bun, and RelKit does not choose its Node version. Adding a Node 22 image was not asked for and is not done.
4. **`core-runtimes.yml` is one called workflow** for CI and for the nightly run: the feature suites, the HTTP suite, creation on Node without Bun, and the containers. The gate requires the whole call, so it no longer reads the single jobs. Redis, SQLite and Sentry conformance moved from the HTTP job to the feature suites, so the feature selection applies to them and each runs on its own leg.
5. **Selecting nothing is allowed.** A pull request that touches no Core path skips the feature legs; the HTTP suite, creation and the containers always run.
6. **The release gate compares commits,** not only the run: after the green run, a commit that changes a Core path refuses the release. The commit that only versions the packages (it writes `.changeset/release.json` and nothing that versioning does not derive) does not count, so a release does not need a nightly run of its own. After a refusal the maintainer starts the run and re-runs the release; the release workflow does not wait for it by itself.
7. **A dry run proves the issue.** The failing fixture never writes an issue (`DRY_RUN`); the create-or-update logic is tested with a stubbed `gh`.
8. **`createTestApplication` now works on Node,** because Testing is Core. `createTestHttpListener` still needs Bun and says so: it is the real Bun socket path of the disconnect and proxy tests, and an application under test on Node is requested in memory or through `RELKIT_TEST_SERVER_URL`. The templates' own test scripts still run `bun test`.

## Decisions of phase 6, pages and criteria

Decided by the session of phase 6 under the lead's delegation, 2026-12-02, to revisit.

1. **The pages show the newest valid measurement with all three sizes,** not the best one: the reference report of 4.4 (984 ms) instead of that of 3.2, which has only 100 functions and was taken before the memory work. The reports are `apps/docs/data/dev-loop-reference.json` and `dev-loop-runner.json`; verdicts are computed from their raw runs and the current budgets.
2. **The metrics judge reload and memory on the reference machine.** Without a valid report from it they are "no data", even when the GitHub runner measured. The runner's value is shown beside it, and its row on the versioning page decides nothing (D2).
3. **Two metrics are new: creation on Node 22 and 24, and the nightly Core run.** The criteria name both and no report held them. The canary's Node jobs now write a result, and the metrics download records the latest nightly run on `main`. The coverage check alone does not show that the listed tests pass.
4. **The metrics pull request also refreshes the status block,** because both are generated from the same file and `generate:check` would fail otherwise.
5. **The reference report is committed in a pull request merged right before the version pull request,** not on it (D2): the release app rewrites that branch.

## Decisions of phase 7, proof and archive

Decided by the session of phase 7 under the lead's delegation, 2026-12-02, to revisit.

1. **The release workflow refuses a release without its measurements** (`scripts/release-benchmarks.ts`, the `benchmarks` job of `ci.yml`, beside the nightly gate). The specification says "the release is refused without it", and a checklist step refuses nothing.
2. **"At the release commit" means the released code.** A report cannot be committed at the commit it measured, so the gate accepts a measurement when nothing the benchmark installs, builds or runs differs between the measured tree and the released one. Package and integration sources and manifests, patches, the root manifest, lockfile and configuration, and the benchmark's own files count; tests and prose do not, nor does the commit that only versions the packages.
3. **Trees are compared, not histories.** Pull requests are squashed, so a measured branch commit is never an ancestor of the release. The gate fetches it by its SHA, which GitHub keeps reachable from the pull request.
4. **The gate also requires the GitHub runner's report of the same code,** because a published release has to show both hosts' values. The runner's values are shown and do not decide. Its report comes from a dispatched run of the branch, whose commit is a real one and not a pull request's merge commit.
5. **The reference machine is named in code** (Apple M1 Pro, 10 cores). A report from another machine is refused; a new machine is a change to that constant.
6. **A Core path is every source of `relkit`.** `diagnostics/`, `index.ts` and the package manifest (its exports) selected no test and did not count for the nightly gate, and the server launcher selected only the CLI's tests. They now select every feature.
7. **The check starter runs only its own runtime** (CodeQL, command-line injection). A linked `tsgo` without its package is checked unstaged.
8. **A stalled registry read is repeated, not rerun by hand:** Bun sets no limit for a silent connection, so the release staging's lockfile step retries its own timeout.

## Open questions

1. **The container's limits.** Decided after task 1.3: 4 CPUs pinned to cores 0-3, 6 GiB of memory with no swap, and the benchmark on a named volume limited to 100 MB/s for reads and writes on the device that holds Docker's data. The proposed 8 GiB is not used: Docker Desktop's VM on the reference machine has 7.72 GiB, so an 8 GiB limit is written to the control group but never binds; 6 GiB is enforced on both hosts and leaves room above the benchmark's peak of 1.3 GiB. Every other proposed limit is enforced on the reference machine and on GitHub runners on Azure and AWS (`evidence/report.md`, 1.3). The container mode compares `memory.max` with the container's `MemTotal`, and finds the disk device per host (`/dev/sda` on Azure, `/dev/dm-0` on AWS, `/dev/vda` on Docker Desktop). Decided by the lead under the owner's delegation, 2026-12-02, to revisit.
2. **The restated memory figure.** `relkit check` may add at most **260 MiB** to the peak memory of the project's own `tsc` at 100 functions, judged on the median of three runs (10 and 500 functions, advisory: 260 and 150 MiB). Measured in the container after D5: median 212.5 MiB on the reference machine and 210 to 224 MiB on three GitHub runners, single runs 204 to 228, against 457 to 469 MiB at `v0.10.0` (`evidence/report.md`, 4.4). The margin is 14 percent over the largest run. Decided by the lead under the owner's delegation, 2026-12-02, to revisit.
3. **Which measurement judges reload at 100 functions.** Decided by the owner, 2026-12-02: the reference machine in the container, measured while it is quiet (D2); see the decisions of phase 3.
4. **Reload at 100 functions misses the budget on the quiet reference machine by 3.8 percent** (task 3.3, D4). About 60 percent of a save is work over the whole graph; the one cost that is not whole-graph work and is large enough (reading and prefiltering every source on every save, about 75 ms) needs source facts carried between checks, the first step of incremental compilation. Options: bring that step into this change; change the reference limits; or change what the budget samples (the p95 of 20 saves is the second save after start, while steady saves measure 800 to 900 ms). Decided by the owner, 2026-12-02: cache per-content work in normalization (decisions of phase 3, item 4).
