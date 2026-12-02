# Meet the 1.0 criteria that are still open

## Why

The versioning page says what has to be true before 1.0. After `measure-core-and-promote-realtime` and `promote-agent-adapters`, three of those things are still not true.

- **Reload is over its limit where it is measured.** The criterion is a save serving again in under 1 second at p95 for a 100-function app. On an M1 Pro it holds: 690 to 767 ms on 2026-11-06. On GitHub's shared 4-core runner it does not: 1890 ms at `0.9.0` and 2415 ms on 2026-11-23. Nothing says which machine decides, the two runs are not comparable, and nobody has checked whether the rise on the runner is noise or a regression. The budget check has been advisory since `0.9.0`.
- **The memory criterion cannot be met as written.** It says `relkit check` uses no more memory than `tsc`. The lead review plan measured why that is impossible: `relkit check` runs the project's own `tsc` and is charged for it, plus the CLI process, an evaluator child and a second TypeScript program inside the CLI for the route-module and event-source checks. At 100 functions it measured about 3 times `tsc` on the Mac and 2.4 times on the runner, and it left three options to the maintainer. No decision was recorded.
- **"Core is tested on every Tier 1 runtime" is not shown.** CI runs the HTTP suite of the `api` template and three provider conformance suites on Bun, Node 22 and Node 24. For most Core features, nothing in CI serves the feature on Node, and no file says which test proves which feature on which runtime.

The pages that report these numbers are also stale: the benchmarks page shows a local run of 2026-11-04.

## What Changes

- **The benchmark runs in a container with fixed CPU, memory and disk limits,** on the owner's machine and on GitHub CI with the same image and the same limits. A run records the limits that were enforced and the load of the host, and a run on a busy host is not judged.
- **The 100-function reload budget is met in that container.** The rise on the GitHub runner is traced first. The 10- and 500-function budgets stay measured and advisory; incremental compilation, which the 500-function budget needs, is not part of this change.
- **`relkit check` uses less memory, and the criterion says what RelKit adds.** The second TypeScript program is replaced by generated type assertions that the project's compiler reports, and the evaluator exits before `tsc` starts. The criterion is then restated as the peak memory `relkit check` adds on top of `tsc`, with the figure taken from the measurement and approved by the owner. Every diagnostic keeps its `RELKIT_*` code and its location.
- **Every Core feature names its tests on each Tier 1 runtime.** A table maps each Core feature to the tests that exercise it with an application served on Bun, on Node 22 and on Node 24, and a repository check fails when a Core feature has none for a runtime. The missing tests are written.
- **CI runs them.** A pull request runs the tests of the features it changes on all three runtimes. A nightly run on `main` runs all of them and opens an issue on failure, and a release requires the latest nightly run to be green.
- **The versioning page shows where each criterion stands,** generated from the CI reports, and the benchmarks page shows the container's limits and both hosts' results.

No public API changes. The text of two 1.0 criteria changes: the reload criterion names the reference container, and the memory criterion is restated.

## Capabilities

### Modified Capabilities

- `development-loop`: the budgets are measured in a reference container; the memory budget is what `relkit check` adds beyond `tsc`; the 100-function budgets block a release.
- `runtime-portability`: every Core feature has named tests on each Tier 1 runtime, and CI runs them on pull requests and nightly.
- `release-stability`: the published 1.0 criteria show their current status.

## Impact

- Packages: `@relkit/cli` (the check command's process layout, the route-module and event-source checks, the generated type assertions, and whatever the reload profile finds), `relkit` (if the reload profile finds costs in the runtime).
- Scripts: the dev-loop benchmark and its budgets, a container definition for it, the metrics targets, and a new coverage table beside the maturity table.
- CI: `release-readiness.yml` (the benchmark job), the `runtime-features` job of `checks.yml`, and a nightly workflow for the full Core set.
- Documentation: the versioning, benchmarks and metrics pages.
- Tests: new tests for Core features that have none on a Node runtime; their number is not known until the baseline.
- Owner actions: Docker on the reference machine, and approval of the container's limits and of the restated memory figure.
