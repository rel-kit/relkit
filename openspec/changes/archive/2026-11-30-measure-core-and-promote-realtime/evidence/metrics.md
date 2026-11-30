# Metrics page (section 8)

The owner's instruction for this change (2026-11-30): prove everything on this machine, defer anything that needs GitHub, and never wait on CI. Each task below says what ran here and what is deferred.

## 8.1 The weekly run opens or updates one metrics pull request

`scripts/metrics/compare.ts` compares a report with `apps/docs/data/metrics.json`: a metric changes when it is new, when its status changes, or when its numeric value moves by more than 10% of the page's value. `scripts/metrics/refresh-pr.ts` writes the data file and the generated page (formatted as `apps/docs/scripts/generate.ts` formats it), commits them on `metrics/refresh`, force-pushes that branch, and then edits the open pull request from that branch or opens one. With `--dry-run` it runs no git or gh command and prints the plan; `--open-pr <n>` answers the open pull request lookup. `metrics.yml` runs it after the report is built, on `main` only, with the release app's token (the app that opens the release pull request).

### The real report

The report is the artifact of the weekly run of 2026-11-23 ([run 45217152002](https://github.com/rel-kit/relkit/actions/runs/45217152002), commit `b6dd9a058aa3`), downloaded read-only with `gh run download 45217152002`. The page data is the checked-in `metrics.json` of 2026-11-06.

### Dry run, no pull request open

`bun scripts/metrics/refresh-pr.ts --report report-2026-11-23.json --run-url https://github.com/rel-kit/relkit/actions/runs/45217152002 --dry-run` exits 0 with `"action": "opened"` and eight changes (seven status changes, and time to a first route moved from 90 s to 13 s). Commands and body:

```text
Commands:
  git switch --force-create metrics/refresh
  write apps/docs/data/metrics.json (2896 bytes)
  write apps/docs/content/_snippets/generated/metrics.mdx (3598 bytes)
  git add apps/docs/data/metrics.json apps/docs/content/_snippets/generated/metrics.mdx
  git commit --message docs(metrics): refresh the metrics page from the weekly report
  git push --force origin HEAD:refs/heads/metrics/refresh
  gh pr list --head metrics/refresh --base main --state open --json number --jq .[0].number // empty
  gh pr create --base main --head metrics/refresh --title docs(metrics): refresh the metrics page from the weekly report --body-file -
```

```markdown
Title: docs(metrics): refresh the metrics page from the weekly report

This pull request updates `apps/docs/data/metrics.json` and the generated metrics page from the report [the weekly metrics run](https://github.com/rel-kit/relkit/actions/runs/45217152002) built on 2026-11-23. Merge it before versioning a release, so the release publishes current numbers.

## What changed

- Creation success on the latest Bun: 5 of 5 templates (met), was no data (no data).
- Time from `create` to a first route: 13 s (met), was 1 min 30 s (met).
- Time from `create` to an app deployed on Railway: no data (no data), was 1 min 40 s (met).
- Runtimes passing the HTTP suite: Bun 1.3.10, Node 22, Node 24 (met), was no data (no data).
- Save-to-serving p95 for a 100-function app: 2415 ms (not met), was no data (no data).
- `relkit check` peak memory compared with `tsc`: 2.49× (not met), was no data (no data).
- Agent eval pass rate (check and tests, first attempt): 33.3% (1 of 3 runs) (met), was no data (no data).
- Issues and PRs from outside contributors per month: 1 in 30 days (not met), was no data (no data).

## Targets not met

- Save-to-serving p95 for a 100-function app: 2415 ms, target Under 1000 ms.
- `relkit check` peak memory compared with `tsc`: 2.49×, target At or below 1×.
- Issues and PRs from outside contributors per month: 1 in 30 days, target 10 or more after launch.

## No data

- Time from `create` to an app deployed on Railway: The walkthrough has not run.

## The report

| Metric                                                | Current                                      | Target                             | Status  | Source                                                                                                                                                   |
| ----------------------------------------------------- | -------------------------------------------- | ---------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creation success on the latest Bun                    | 5 of 5 templates                             | 100% of templates, checked nightly | Met     | create-relkit@latest on Bun 1.4.5.                                                                                                                       |
| Time from `create` to a first route                   | 13 s                                         | Under 5 min                        | Met     | create-relkit --template minimal --install from the packed candidate, one route added, relkit dev answering it; packing the candidate (7 s) is excluded. |
| Time from `create` to an app deployed on Railway      | no data                                      | Under 15 min                       | No data | The walkthrough has not run.                                                                                                                             |
| Runtimes passing the HTTP suite                       | Bun 1.3.10, Node 22, Node 24                 | Bun and Node, then Workers         | Met     | Workers joins the matrix with its Tier 2 target.                                                                                                         |
| Save-to-serving p95 for a 100-function app            | 2415 ms                                      | Under 1000 ms                      | Not met | Dev-loop benchmark, 100 functions.                                                                                                                       |
| `relkit check` peak memory compared with `tsc`        | 2.49×                                        | At or below 1×                     | Not met | Dev-loop benchmark, 100 functions.                                                                                                                       |
| Agent eval pass rate (check and tests, first attempt) | 33.3% (1 of 3 runs)                          | Published every release            | Met     | Graded runs under tests/agent-evals/results.                                                                                                             |
| Issues and PRs from outside contributors per month    | 1 in 30 days                                 | 10 or more after launch            | Not met | Opened since 2026-10-24 by people outside the organization; the target applies after launch.                                                             |
| Publishable packages                                  | 6 first-party plus 18 integrations and tools | 6 first-party plus integrations    | Met     | Non-private manifests under packages/ and integrations/packages/.                                                                                        |

Measured 2026-11-23 at commit `b6dd9a058aa3`. 1 of 9 metrics show "no data" because their CI output was not available to this run.
```

### Dry run, pull request 57 open

`--dry-run --open-pr 57` edits that pull request instead of opening a second one:

```text
  "action": "updated",
  "pullRequest": 57,
  gh pr list --head metrics/refresh --base main --state open --json number --jq .[0].number // empty
  gh pr edit 57 --title docs(metrics): refresh the metrics page from the weekly report --body-file -
```

### The real path against a local remote

To run the non-dry path without GitHub, the script, the page data and the generated page were copied into a throwaway repository under the scratchpad with a local bare repository as `origin` and a stub `gh` on `PATH` that records its calls. Run 1 has no open pull request; before run 2 the stub reports pull request 321 open and `main` gets a new commit; run 3 runs on the branch whose page is already current.

```text
--- run 1 (no open PR)
Switched to a new branch 'metrics/refresh'
To <scratchpad>/live/remote.git
 * [new branch]      HEAD -> metrics/refresh
{"protocol":"relkit.metrics-refresh","action":"opened","pullRequest":321,"changes":8}
--- run 2 (PR 321 open, main moved)
Switched to and reset branch 'metrics/refresh'
To <scratchpad>/live/remote.git
 + ad63e35...317f074 HEAD -> metrics/refresh (forced update)
{"protocol":"relkit.metrics-refresh","action":"updated","pullRequest":321,"changes":8}
--- run 3 (page already current on the branch)
{"protocol":"relkit.metrics-refresh","action":"none","changes":0}
--- gh calls
gh pr list --head metrics/refresh --base main --state open --json number --jq .[0].number // empty
gh pr create --base main --head metrics/refresh --title docs(metrics): refresh the metrics page from the weekly report --body-file -
gh pr list --head metrics/refresh --base main --state open --json number --jq .[0].number // empty
gh pr edit 321 --title docs(metrics): refresh the metrics page from the weekly report --body-file -
--- remote metrics/refresh
317f074 docs(metrics): refresh the metrics page from the weekly report
f12ef0d main moved
db98221 base
 apps/docs/content/_snippets/generated/metrics.mdx | 24 ++++-----
 apps/docs/data/metrics.json                       | 65 ++++++++++++-----------
 2 files changed, 45 insertions(+), 44 deletions(-)
--- reload row of the pushed page
| Save-to-serving p95 for a 100-function app            | 2415 ms                                      | Under 1000 ms
| `relkit check` peak memory compared with `tsc`        | 2.49×                                        | At or below 1×
```

### Tests

`bun test tests/unit/metrics-refresh.test.ts tests/unit/metrics.test.ts`: 16 pass, 0 fail. Each new test was run with the behaviour broken first, and failed:

| Mutation                                                        | Failing tests |
| --------------------------------------------------------------- | ------------- |
| Threshold 30% instead of 10%                                    | 3             |
| A status change is ignored                                      | 1             |
| The "Targets not met" list is dropped                           | 1             |
| An open pull request is never looked up (always open a new one) | 1             |
| The page is not formatted like the docs generator               | 1             |
| `metrics.yml` does not run `refresh-pr.ts`                      | 1             |

`actionlint .github/workflows/metrics.yml` exits 0. A strict `tsc` of the script and the test found that the non-dry run did not pass `--remote`; fixed before the local-remote run.

Deferred (owner, 2026-11-30): the manual run of `metrics.yml` on GitHub, which needs the workflow on `main` and the release app's secrets.

## 8.2 The release checklist merges the metrics pull request

`RELEASE_CHECKLIST.md` has a section "Before versioning a release" whose step is "Merge the open metrics pull request", naming the `metrics/refresh` branch and the rule that opens it.

Before this task, `bun x prettier --check RELEASE_CHECKLIST.md` exited 1 (`[warn] RELEASE_CHECKLIST.md`): the rename from ZSys to RelKit (`f64b4ef2b`) left nine table rows misaligned. `prettier --write` realigned them (whitespace only, 38 lines) and the check now exits 0 (`All matched files use Prettier code style!`).

## 8.3 The release workflow builds and attaches the report

`metrics.yml` no longer runs on `release: published` and no longer uploads to a release (that upload failed with HTTP 422 on the immutable `v0.9.0` release). Its permissions drop to `contents: read`. The release workflow (`ci.yml`) has a job `metrics-report` that runs in `publish` mode: it downloads the outputs of the CI run that verified the release commit (`ci_run_id`), the latest nightly creation canary and the latest walkthroughs with `scripts/metrics/download-inputs.sh` (the same script the weekly run now uses), counts outside contributions, builds `release-metrics/metrics.json` and uploads it as the artifact `release-metrics-<sha>`. `publish` needs that job, downloads the artifact, and takes its upload list from `scripts/release-assets.sh`, which requires and lists the report in `publish` mode. The upload runs before `gh release edit --draft=false`, so the report is on the release before it is published. A recovery run, which builds no report, attaches none.

### The report, built locally as the job builds it

The verifying run is the latest successful `checks.yml` run on `main` (46197526119, commit `827fec92aa92`, 2026-11-28). The downloads are read-only.

```text
$ bash scripts/metrics/download-inputs.sh metrics-inputs 46197526119
no valid artifacts found to download
::notice::No artifacts to download from railway-newcomer.yml run 46438240389.
exit=0
$ find metrics-inputs -name "*.json"
  metrics-inputs/agent-evals-46197526119-1/summary.json
  metrics-inputs/dev-loop-benchmark-46197526119-1/report.json
  metrics-inputs/metrics-creation-canary-agent-46266962680/canary-agent.json
  metrics-inputs/metrics-creation-canary-api-46266962680/canary-api.json
  metrics-inputs/metrics-creation-canary-fullstack-46266962680/canary-fullstack.json
  metrics-inputs/metrics-creation-canary-minimal-46266962680/canary-minimal.json
  metrics-inputs/metrics-creation-canary-tasks-46266962680/canary-tasks.json
  metrics-inputs/metrics-runtime-http-bun-24/runtime-http-bun-24.json
  metrics-inputs/metrics-runtime-http-node-22/runtime-http-node-22.json
  metrics-inputs/metrics-runtime-http-node-24/runtime-http-node-24.json
  metrics-inputs/metrics-walkthrough-first-route-45214670028/walkthrough-first-route.json
$ bun scripts/metrics/contributions.ts ...
$ GITHUB_SHA=827fec92aa92 bun scripts/metrics.ts --inputs metrics-inputs --output release-metrics
{"protocol":"relkit.metrics-written","output":"release-metrics/metrics.json","metrics":9,"noData":1}
exit=0
```

| Metric                | Value                                        | Status  |
| --------------------- | -------------------------------------------- | ------- |
| creation-success      | 5 of 5 templates                             | met     |
| time-to-first-route   | 13 s                                         | met     |
| time-to-railway       | no data                                      | no-data |
| runtimes-http         | Bun 1.3.10, Node 22, Node 24                 | met     |
| reload-p95            | 1046 ms                                      | not-met |
| check-memory          | 2.36×                                        | not-met |
| agent-eval-pass-rate  | 33.3% (1 of 3 runs)                          | met     |
| outside-contributions | 1 in 30 days                                 | not-met |
| published-packages    | 6 first-party plus 18 integrations and tools | met     |

### The attach list

The step body between `if test "$MODE" = publish` and `gh release upload` was extracted from `ci.yml` and run with bash in a directory whose `npm-release/` holds one empty file for each of the 30 assets of `v0.9.4` (names from `gh release view v0.9.4 --json assets`) and whose `release-metrics/` holds the report above. The 24 `.tgz` lines are left out here.

```text
--- MODE=publish
gh release upload v0.9.4 31 files --clobber
  npm-release/create-relkit-0.9.4.tgz
  npm-release/relkit-0.9.4.tgz
  npm-release/relkit-ai-sdk-0.9.4.tgz
  npm-release/relkit-app-0.9.4.tgz
  npm-release/relkit-aws-0.9.4.tgz
  npm-release/relkit-better-auth-0.9.4.tgz
  npm-release/relkit-cli-0.9.4.tgz
  npm-release/relkit-client-0.9.4.tgz
  npm-release/relkit-cloudflare-0.9.4.tgz
  npm-release/relkit-docker-0.9.4.tgz
  npm-release/relkit-drizzle-0.9.4.tgz
  npm-release/relkit-effect-mq-0.9.4.tgz
  npm-release/relkit-inngest-0.9.4.tgz
  npm-release/relkit-inspector-0.9.4.tgz
  npm-release/relkit-langchain-0.9.4.tgz
  npm-release/relkit-local-0.9.4.tgz
  npm-release/relkit-otlp-0.9.4.tgz
  npm-release/relkit-postgres-0.9.4.tgz
  npm-release/relkit-pulumi-0.9.4.tgz
  npm-release/relkit-redis-0.9.4.tgz
  npm-release/relkit-s3-0.9.4.tgz
  npm-release/relkit-sentry-0.9.4.tgz
  npm-release/relkit-testing-0.9.4.tgz
  npm-release/relkit-trigger-0.9.4.tgz
  npm-release/SHA256SUMS
  npm-release/SHA512SUMS
  npm-release/manifest.json
  npm-release/RELEASE_NOTES.md
  npm-release/evidence-0.9.4.tar.gz
  npm-release/evidence-0.9.4.tar.gz.sha256
  release-metrics/metrics.json
exit=0
--- MODE=recover
0
--- MODE=publish, report missing
Missing the release metrics report release-metrics/metrics.json
exit=1
```

macOS ships bash 3.2, which has no `mapfile`; the first version of the step used it and a process substitution that would hide a failing list. The step now reads the list from a command substitution, so a missing report fails the step (last case above).

### Tests and lint

`bun test tests/unit/release-metrics.test.ts tests/unit/ci-workflow.test.ts tests/unit/metrics-refresh.test.ts`: all pass. Each test of `release-metrics.test.ts` was run with the behaviour broken first, and failed: the report not listed; `SHA512SUMS` dropped and the evidence checksum dropped (assets the release already attached); `publish` not needing `metrics-report`; the `release: published` trigger kept; the download ignoring the given run id.

`actionlint .github/workflows/*.yml` reports three findings, all in `ci.yml` and all present on the commit before this task: the keys `cache-mode` and `concurrency.queue`, which actionlint 1.7.12 does not know, and SC2016 (info) on the GraphQL query that is single-quoted on purpose. Every other workflow passes. `shellcheck` passes on both new scripts.

Deferred (owner, 2026-11-30): a dry run of the release workflow on GitHub, which needs the workflow on `main`, the npm environment and the release app.

## 8.4 "No data" names the job, and the weekly run fails on a dropped result

`MEASURED_BY` in `scripts/metrics/metric-support.ts` names the CI job that measures each metric, as its workflow names it, and every "no data" detail ends with "Measured by <job>." The page shows it in the Source column. On the report built in 8.3, the one metric without a value reads: "The walkthrough has not run. Measured by the job `Deploy the api template to Railway on the <runtime> image` of railway-newcomer.yml."

`scripts/metrics/coverage.ts` lists the metrics the inputs hold a result for (a stubbed walkthrough is not one; a dev-loop benchmark is one for reload p95 and check memory) and exits 1 for each such metric the report shows without a value, naming the job. `metrics.yml` runs it right after the report is built, on the same inputs and report.

### The fixture

`tests/fixtures/metrics/unreported` holds one creation canary result (`inputs/canary-api.json`), the report of the weekly run of 2026-11-23 (`report-with-canary.json`) and the same report with creation success shown as "no data" (`report-without-canary.json`). The first fixture directory was named `coverage/`, which `.gitignore` ignores; it was renamed before the commit.

```text
$ bun scripts/metrics/coverage.ts --inputs tests/fixtures/metrics/unreported/inputs --report tests/fixtures/metrics/unreported/report-with-canary.json
Every metric with a result in the inputs has a value in the report.
exit=0
$ bun scripts/metrics/coverage.ts --inputs tests/fixtures/metrics/unreported/inputs --report tests/fixtures/metrics/unreported/report-without-canary.json
::error::The inputs hold a result for creation-success, measured by the job `Create <template> on the latest Bun` of creation-canary.yml, but the report shows it without a value.
exit=1
```

On the real inputs downloaded in 8.3 (CI run 46197526119 and the latest canary and walkthroughs), the check exits 0.

### Tests

`bun test` of `metrics-coverage`, `metrics`, `metrics-refresh`, `release-metrics`, `launch-checklist` and `ci-workflow` under `tests/unit`: 36 pass, 0 fail. Each test of `metrics-coverage.test.ts` was run with the behaviour broken first, and failed: "no data" without the job; a job name that is not in its workflow (`Agent evals`); the canary result not counted; a stubbed walkthrough counted; the check never exiting 1; `metrics.yml` without the check step. `actionlint .github/workflows/metrics.yml` exits 0.
