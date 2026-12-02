# RelKit Gate 16 Release Checklist

Use this checklist for the release candidate described by [Gate 16](docs/relkit-typescript-poc-review-gates-v3.md#gate-16--final-release-acceptance). Every evidence slot must name a reproducible command output, artifact path, checksum, or review record. An empty slot or `NOT RUN` result is not approval.

> Current repair status (`2026-08-19`): the owner waived a fresh AWS product
> lifecycle as an archive prerequisite because repeated runs were too slow.
> This is not passing cloud evidence: current product-image attempts timed out
> at service readiness before capability smoke, and independent cleanup found
> zero live tagged resources. Fresh exact `RELKIT_AWS_INTEGRATION=0 bun run
test:all` passes every local layer, including all seven Playwright tests. Gate
> 16 remains pending for complete-branch final review; no approval is recorded.

## Before versioning a release

- [ ] Merge the open metrics pull request. The weekly metrics run opens it from the branch
      `metrics/refresh` when a metric's status changes or its value moves by more than 10%, so
      the release publishes current numbers on the metrics page. When no metrics pull request is
      open, the page is current.
- [ ] Reference measurement. On the reference machine, with Docker running and no other building or
      testing job, measure the commit to release, with all three sizes. The release job `benchmarks`
      refuses the release when this step was not done for the released code:

  ```bash
  bun scripts/benchmark-dev-loop.ts --container --runs 3 --output apps/docs/data/dev-loop-reference.json
  bun scripts/check-dev-loop-budgets.ts --report apps/docs/data/dev-loop-reference.json
  ```

  The second command has to pass. It refuses a measurement whose limits were not enforced or whose
  host was busy, and fails when a budget for 100 functions is missed: in both cases the release does
  not continue. Copy the GitHub runner's report of the same commit beside it and generate the pages.
  It is the artifact `dev-loop-benchmark-<run>-<attempt>` of a CI run dispatched for the branch that
  holds the commit (`gh workflow run checks.yml --ref <branch>`), so that the report names that commit
  and not a pull request's merge commit:

  ```bash
  gh run download <run> --name dev-loop-benchmark-<run>-<attempt> --dir test-results/runner
  cp test-results/runner/report.json apps/docs/data/dev-loop-runner.json
  bun --cwd=apps/docs run generate
  ```

  Commit `apps/docs/data/dev-loop-reference.json`, `apps/docs/data/dev-loop-runner.json` and the
  generated pages in a pull request, and merge it right before the version pull request, so that
  only data and versions change after the measured commit. Check it with
  `RELEASE_SHA=$(git rev-parse HEAD) bun scripts/release-benchmarks.ts` once it is committed.

## Candidate record

| Field                    | Value                                                                                                 |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| Release/version          | `0.0.0`                                                                                               |
| Base commit              | `b94efe52729ba161c6c6fb0ee02988f40c7f6fba`                                                            |
| Candidate commit         | Historical `73a7e3c16e0add0fe4a984d450f1e1c65a4499be`; current corrective changes remain uncommitted  |
| Verification environment | Bun `1.3.10`; Node `v24.12.0`; Pulumi `v3.258.0`; macOS `15.7.1` (`24G309`), `arm64`; AWS `us-east-1` |
| Prepared by / date       | `mustafa` / `2026-08-19`                                                                              |
| Gate status              | `[x] pending` `[ ] rejected` `[ ] approved`                                                           |

## Required Gate 16 evidence

| Required item                                   | Command or source                                         | Evidence slot                                                                                                                                                                                                                                                           | Result / reviewer                                                                                                                                  |
| ----------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean frozen install                            | `bun install --frozen-lockfile`                           | [17.19 reproduction](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)                                                                                                                                                         | current same-directory pass; clean-candidate reproducibility remains unproven while the checkout is dirty                                          |
| Full verification output                        | `bun run verify`                                          | [17.19 reproduction](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)                                                                                                                                                         | current local pass; fresh exact `RELKIT_AWS_INTEGRATION=0 bun run test:all` passed every local layer                                               |
| Playwright/browser output                       | `bun run test:e2e`                                        | [17.19 E2E rerun](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/e2e-rerun.md)                                                                                                                                                                      | retained direct pass and isolated 6/6 rerun; fresh exact root `test:all` passed all 7 Playwright tests                                             |
| Container lifecycle output                      | `bun run test:container`                                  | [17.19 reproduction](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md); [17.10 report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.10/container-report.md)                                                 | pass; exit `0`; 3 tests/19 assertions                                                                                                              |
| Packed `create-relkit` smoke output             | `bun run scripts/pack-and-smoke-create-relkit.ts`         | [17.19 reproduction](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)                                                                                                                                                         | current local pass; 29 packages; retained transcript is historical                                                                                 |
| Performance baseline and environment            | `bun run scripts/performance.ts`                          | [17.16 baseline](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.16/acceptance-report.md)                                                                                                                                                               | pass; five stable runs; first baseline retained; thresholds intentionally `null`                                                                   |
| Recursive synthetic-secret scan                 | Gate 16 security scan record                              | [17.13 scan](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.13/acceptance-report.md); [17.19 post-evidence scan](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)                                            | pass; post-evidence scan covered 2,604 files with zero matches                                                                                     |
| Public declaration scan                         | `bun run scripts/check-public-declarations.ts`            | [17.14 scans](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.14/acceptance-report.md); [current verify](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)                                                     | pass; 14 public packages; zero leaks                                                                                                               |
| Generated artifact checksum list                | Release artifact/checksum record                          | [17.15 checksums](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.15/acceptance-report.md); [`RELEASE_NOTES.md`](RELEASE_NOTES.md)                                                                                                                      | pass; 30 packages and 3 templates identical across roots                                                                                           |
| Isolated AWS acceptance and destroy report      | `bun run test:deployment` plus release-gated AWS evidence | [17.19 AWS waiver](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/aws-integration-rerun.md); [17.12 detailed report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.12/acceptance-report.md)                                       | local/mock pass; current product cloud acceptance owner-waived after readiness timeout, not passed; cleanup audit found zero live tagged resources |
| Reviewed [`RELEASE_NOTES.md`](RELEASE_NOTES.md) | Package/template/checksum release output                  | [`RELEASE_NOTES.md`](RELEASE_NOTES.md); [17.15 checksums](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.15/acceptance-report.md); release-owner sign-off below                                                                                        | reviewed; package/template/checksum output matches retained evidence                                                                               |
| Completed checklist                             | This file, including all criteria and signatures          | [17.17 criteria](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md); completed rows below; owner sign-offs below; [17.19 reproduction](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md) | historical 40/40 record retained; current Gate 16 pending final review                                                                             |

## Gate 16 reproduction commands

Record the exact transcript, exit code, duration, and generated-output/no-diff result for each command.

|   # | Reproduction command                                                                | Evidence slot                                                                                                                                                                                                              | Exit code / reviewer                                                                                                             |
| --: | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
|   1 | `bun install --frozen-lockfile`                                                     | [raw/result](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/01-bun-install.result.txt) and [report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)         | `0`; `0.018s`; no changes                                                                                                        |
|   2 | `bun run verify`                                                                    | [raw/result](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/02-bun-verify.result.txt) and [report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)          | `0`; `50.411s`; generated no-diff                                                                                                |
|   3 | `bun run test:e2e`                                                                  | [raw/result](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/03-bun-test-e2e.result.txt) and [E2E rerun](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/e2e-rerun.md)               | retained `0`; isolated rerun 6/6; fresh exact root `test:all` passed 7/7                                                         |
|   4 | `bun run test:container`                                                            | [raw/result](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/04-bun-test-container.result.txt) and [report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)  | `0`; `1.891s`; 3 tests/19 assertions                                                                                             |
|   5 | `bun run scripts/pack-and-smoke-create-relkit.ts`                                   | [raw/result](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/05-packed-smoke.result.txt) and [report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)        | historical `0`; `30.411s`; 27 packages                                                                                           |
|   6 | `bun run test:deployment`                                                           | [raw/result](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/06-bun-test-deployment.result.txt) and [report](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md) | `0`; `2.772s`; 14 passed/1 release case skipped                                                                                  |
|   7 | Release-gated AWS integration, smoke, destroy, and independent cleanup verification | [17.19 AWS waiver](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/aws-integration-rerun.md)                                                                                                            | owner-waived; current product attempts timed out at readiness before smoke; independent cleanup found zero live tagged resources |

## Final reviewer questions

|   # | Acceptance question                                                       | Evidence slot                                                                                                   | Answer / reviewer                                                                                             |
| --: | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
|   1 | Can a new developer create and run a project using only the docs?         | [17.11](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.11/acceptance-report.md)                | historical pre-repair pass; current docs/local flow is separately verified, not a clean-candidate claim       |
|   2 | Does every execution source converge on the function engine?              | [17.17](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md)                | historical pre-repair matrix; current runtime changes require fresh release review                            |
|   3 | Does the inspector show exactly the active graph?                         | [17.9](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.9/e2e-report.md)                         | pass; mustafa — active graph hash and versioned inspector data matched                                        |
|   4 | Can request logs and traces be previewed live?                            | [17.9](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.9/e2e-report.md)                         | pass; mustafa — live request, correlated log, and trace rendered                                              |
|   5 | Are event listeners modeled as triggers rather than a separate primitive? | [17.14](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.14/acceptance-report.md)                | pass; mustafa — generic-trigger terminology and scope scans found no subscription primitive                   |
|   6 | Is Effect fully internal to the public developer experience?              | [17.14](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.14/acceptance-report.md)                | pass; mustafa — public declaration scan found zero Effect leaks                                               |
|   7 | Is Pulumi the only deployment engine?                                     | [17.12](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.12/acceptance-report.md)                | pass; mustafa — Automation API/Pulumi lifecycle and scope scan passed                                         |
|   8 | Do file moves preserve stable graph/cloud identity?                       | [17.19 AWS waiver](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/aws-integration-rerun.md) | historical deployment evidence only; current product cloud acceptance was waived and is not claimed as a pass |
|   9 | Can durable jobs/events recover with documented duplicate semantics?      | [17.17](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md)                | pass; mustafa — restart evidence proves recovery and acknowledgement-gap duplicates                           |
|  10 | Did recursive secret scans pass?                                          | [17.19 scan](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/reproduction-report.md)         | pass; mustafa — 2,604 files and 340,604,821 bytes scanned; zero matches                                       |
|  11 | Can the cloud acceptance stack be destroyed cleanly?                      | [17.19 AWS waiver](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.19/aws-integration-rerun.md) | current attempts reached guaranteed destroy; independent tag/status cleanup found zero live resources         |

## Final POC acceptance criteria

### 25.1 Authoring

| Check | Criterion                                                                   | Evidence slot                                                                                                | Reviewer / result |
| ----- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------- |
| `[x]` | A generated project uses the directory and suffix conventions in Section 5. | [17.17 criterion 1](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Convention violations produce warnings and do not remove descriptors.       | [17.17 criterion 2](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Functions are the only authored handlers.                                   | [17.17 criterion 3](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Routes, jobs, event triggers, and tools target functions.                   | [17.17 criterion 4](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Event authoring uses `defineEvent` and `onEvent`.                           | [17.17 criterion 5](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Application examples use normal async TypeScript and Standard Schema.       | [17.17 criterion 6](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Public declarations expose no Effect types.                                 | [17.17 criterion 7](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

### 25.2 Compilation and graph

| Check | Criterion                                                              | Evidence slot                                                                                                 | Reviewer / result |
| ----- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| `[x]` | One deterministic graph describes all managed concepts.                | [17.17 criterion 8](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md)  | mustafa; pass     |
| `[x]` | The runtime manifest hash matches the graph hash.                      | [17.17 criterion 9](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md)  | mustafa; pass     |
| `[x]` | Routes and event listeners compile to generic trigger nodes.           | [17.17 criterion 10](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | No executable closure or resolved secret appears in graph JSON.        | [17.17 criterion 11](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Two clean compilations from different paths produce identical outputs. | [17.17 criterion 12](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Graph diff identifies breaking contract changes.                       | [17.17 criterion 13](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

### 25.3 Runtime

| Check | Criterion                                                                                            | Evidence slot                                                                                                 | Reviewer / result |
| ----- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| `[x]` | All execution paths use the same function engine.                                                    | [17.17 criterion 14](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Cancellation reaches `ctx.signal`.                                                                   | [17.17 criterion 15](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Declared errors, timeouts, cancellations, provider failures, and defects are distinguished.          | [17.17 criterion 16](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | All framework terminal logs use Effect logging sinks.                                                | [17.17 criterion 17](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Global provider selection works for development, test, and production.                               | [17.17 criterion 18](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Local jobs and durable event listeners recover after restart with documented at-least-once behavior. | [17.17 criterion 19](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

### 25.4 Inspector

| Check | Criterion                                                                                                                                                                   | Evidence slot                                                                                                 | Reviewer / result |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| `[x]` | The Next.js inspector shows graph, routes, functions, jobs, events/listeners, buckets, cache, tools, agents, requests, logs, traces, environment metadata, and diagnostics. | [17.17 criterion 20](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | A request appears live and links to its trace.                                                                                                                              | [17.17 criterion 21](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Invalid source does not stop the last valid generation.                                                                                                                     | [17.17 criterion 22](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | The inspector consumes only versioned APIs.                                                                                                                                 | [17.17 criterion 23](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Secret values are not exposed.                                                                                                                                              | [17.17 criterion 24](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

### 25.5 Project creation and testing

| Check | Criterion                                                                                                                                          | Evidence slot                                                                                                 | Reviewer / result |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| `[x]` | `bunx create-relkit@latest my-app` produces a complete project.                                                                                    | [17.17 criterion 25](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | The generated project passes install, check, typecheck, test, and build.                                                                           | [17.17 criterion 26](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | The example route runs and appears in the inspector.                                                                                               | [17.17 criterion 27](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | The framework test suite covers type, compiler, graph, provider, runtime, restart, browser, generator, deployment, container, and security layers. | [17.17 criterion 28](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | `bun run verify` is deterministic and documented.                                                                                                  | [17.17 criterion 29](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

### 25.6 Deployment

| Check | Criterion                                                                 | Evidence slot                                                                                                 | Reviewer / result |
| ----- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| `[x]` | Pulumi is the deployment engine.                                          | [17.17 criterion 30](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | AWS is the first cloud target.                                            | [17.17 criterion 31](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Deployment consumes a provider-neutral plan derived from the graph.       | [17.17 criterion 32](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Preview, up, outputs, refresh, and destroy work through Automation API.   | [17.17 criterion 33](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Stable descriptor IDs preserve cloud resource identity across file moves. | [17.17 criterion 34](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | A no-op update is actually a no-op.                                       | [17.17 criterion 35](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | An isolated acceptance stack can be destroyed cleanly.                    | [17.17 criterion 36](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

### 25.7 Scope integrity

| Check | Criterion                                                                                                                                           | Evidence slot                                                                                                 | Reviewer / result |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------- |
| `[x]` | No plugin system or extension marketplace exists in the POC.                                                                                        | [17.17 criterion 37](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | No alternate infrastructure engine is required.                                                                                                     | [17.17 criterion 38](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | No Rust component exists.                                                                                                                           | [17.17 criterion 39](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |
| `[x]` | Out-of-scope application concerns do not appear as graph node kinds, generated project directories, inspector navigation, or implementation phases. | [17.17 criterion 40](openspec/changes/implement-relkit-typescript-poc-v3/evidence/17.17/acceptance-report.md) | mustafa; pass     |

## Owner sign-off

Each role must sign after reviewing the evidence. If one person covers multiple roles, each applicable row still requires a separate recorded approval.

| Owner role                   | Name    | Signature / approval | Date       | Evidence reviewed                                                                                                                                                                                                              |
| ---------------------------- | ------- | -------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Compiler/graph owner         | mustafa | mustafa              | 2026-08-19 | `evidence/17.14/acceptance-report.md`; `evidence/17.15/acceptance-report.md`; `evidence/17.17/acceptance-report.md`; `bun run test:compiler` (46 pass, 450 assertions)                                                         |
| Runtime/reliability owner    | mustafa | mustafa              | 2026-08-19 | `evidence/17.9/e2e-report.md`; `evidence/17.10/container-report.md`; `evidence/17.12/acceptance-report.md`; `bun run test:integration` (37 pass, 302 assertions); `bun run test:restart` (6 pass, 32 assertions)               |
| Developer-experience owner   | mustafa | mustafa              | 2026-08-19 | `evidence/17.11/acceptance-report.md`; `evidence/17.14/acceptance-report.md`; `bun run test:generator` (15 pass, 410 assertions); `bun run test:types`; packed smoke (27 packages)                                             |
| Observability/security owner | mustafa | mustafa              | 2026-08-19 | `evidence/17.9/e2e-report.md`; `evidence/17.13/acceptance-report.md`; `evidence/17.16/acceptance-report.md`; `bun run test:security` (2 pass, 15 assertions); `bun run scripts/secret-scan.ts` (zero matches)                  |
| Inspector/frontend owner     | mustafa | mustafa              | 2026-08-19 | `evidence/17.9/e2e-report.md` (accepted 6/6 E2E rerun); `evidence/17.14/acceptance-report.md`; `evidence/17.17/acceptance-report.md`; `bun run test:inspector` (5 pass, 27 assertions)                                         |
| Cloud/deployment owner       | mustafa | mustafa              | 2026-08-19 | `evidence/17.12/acceptance-report.md`; `evidence/17.14/acceptance-report.md`; `evidence/17.17/acceptance-report.md`; `RELKIT_AWS_INTEGRATION=0 bun run test:deployment` (14 pass, 1 skipped); AWS lifecycle and cleanup report |
| Release owner                | mustafa | mustafa              | 2026-08-19 | `evidence/17.15/acceptance-report.md`; `evidence/17.16/acceptance-report.md`; `evidence/17.17/acceptance-report.md`; `RELEASE_NOTES.md`; `bun run verify` (passed)                                                             |

## Gate decision

Approve Gate 16 only when every required evidence item, acceptance criterion, checksum, documentation run, and owner sign-off is complete. Reject the candidate for any missing result or for a new developer workflow failure, execution path that bypasses the engine, inspector/graph mismatch, secret leak, subscription primitive, public Effect leak, non-Pulumi deployment path, unstable file-move identity, unproven durable recovery/duplicate behavior, or incomplete cloud cleanup.

| Decision              | Name | Signature / approval | Date | Notes / evidence                                                                                                                     |
| --------------------- | ---- | -------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `[ ]` Approve Gate 16 | —    | —                    | —    | Pending: complete-branch final review; fresh local validation passes and current product AWS acceptance is owner-waived, not passed. |
| `[ ]` Reject Gate 16  | —    | —                    | —    | No current rejection is recorded; await the required fresh final review.                                                             |
