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
