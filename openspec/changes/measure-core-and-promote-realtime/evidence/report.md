# Evidence: measure-core-and-promote-realtime

Each section names the task it records. Repository paths are relative to the repository root. Run IDs are GitHub Actions runs of `rel-kit/relkit`.

## 1.1 Baseline

Recorded on 2026-11-30 from `gh run list`, `gh run view`, `gh variable list`, `gh secret list` and the workflow files on `main` at `827fec92a`.

### Run history of `railway-newcomer.yml`

`gh run list --workflow railway-newcomer.yml --limit 200` returns 51 runs, the first on 2026-11-06 and the last on 2026-11-28.

| Event          | Conclusion        | Runs |
| -------------- | ----------------- | ---- |
| `pull_request` | `skipped`         | 50   |
| `pull_request` | `action_required` | 1    |

- No run has executed the job. Every run is a `pull_request` run; the workflow has never run on `workflow_dispatch` and has no schedule.
- The one `action_required` run is 42890611780 (2026-11-10), from a pull request whose head is a fork. It waits for a maintainer's approval; had it been approved, the job's `if` would still have skipped it, because the head repository is not this one.
- `vercel-newcomer.yml` and `cloudflare-newcomer.yml` have the same history: 50 skipped `pull_request` runs and one `action_required` run from the same fork pull request, and nothing else.

### What the workflow reads

From `.github/workflows/railway-newcomer.yml`. The job runs only when `vars.RELKIT_TEST_RAILWAY == '1'` and the event is not a pull request from a fork.

| Name                  | Kind                | Used for                             | Set on the repository |
| --------------------- | ------------------- | ------------------------------------ | --------------------- |
| `RELKIT_TEST_RAILWAY` | repository variable | the job's `if`, and passed as `env`  | no                    |
| `RAILWAY_WORKSPACE`   | repository variable | the workspace the project is made in | no                    |
| `RAILWAY_API_TOKEN`   | repository secret   | the Railway account token            | no                    |

What the repository holds today (names only):

- Repository variables: `NPM_RELEASES_ENABLED`, `RELEASE_APP_CLIENT_ID`.
- Repository secrets: `RELEASE_APP_PRIVATE_KEY`.
- Organization variables and secrets visible to the repository: none.
- Environments: `npm`. The Railway job names no environment, so its secrets would not apply.

None of the three names the workflow reads exists, which is why every run is skipped. The same holds for the Vercel workflow (`RELKIT_TEST_VERCEL`, `VERCEL_TEAM_ID`, secrets `VERCEL_TOKEN`, `RELKIT_TEST_VERCEL_DATABASE_URL`) and the Cloudflare workflow (`RELKIT_TEST_CLOUDFLARE`, `CLOUDFLARE_ACCOUNT_ID`, secrets `CLOUDFLARE_API_TOKEN`, `RELKIT_TEST_CLOUDFLARE_DATABASE_URL`).

### Realtime suites: runner and workflow

The runner is the test API the file imports (`vitest` or `bun:test`). "Workflow" is the job that runs the file today.

| Suite                                                                                                            | Runner                     | Runs in                                                                                                 |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/relkit/tests/realtime` (9 files, own `vitest.config.ts`, coverage thresholds)                          | Vitest                     | no workflow; locally `bun run test:packages` (through `verify`) or the `relkit` package's `test` script |
| `packages/relkit/tests/providers-local/realtime.test.ts`                                                         | Vitest                     | no workflow; `test:packages` only                                                                       |
| `packages/client/tests/realtime/session.test.ts`                                                                 | Vitest                     | no workflow; `test:packages` only                                                                       |
| `packages/client/tests/compatibility/realtime-manager.test.ts`                                                   | `bun:test`                 | no workflow; `test:packages` only                                                                       |
| `tests/runtime-rpc/runtime-hono/realtime-rpc.test.ts`, `realtime-abort.test.ts`, `realtime-cancel-log.test.ts`, `realtime-session-guard.test.ts` | Vitest | no workflow; locally `bun run test:runtime-rpc`, which `bun run test` includes and `verify` does not |
| `tests/runtime-rpc/runtime-hono/realtime-abort.bun.test.ts`, `realtime-cancel-log.bun.test.ts`, `realtime-session-guard.bun.test.ts` | `bun:test` | no workflow; no root script names them either                                                        |
| `packages/testing/tests/conformance/local-storage.test.ts` (local provider against the realtime conformance suite, in process) | Vitest | no workflow; `test:packages` only                                                                  |
| `integrations/packages/redis/tests/runtime-conformance.test.ts` (cache, realtime and agent state, spawned on Bun and on Node) | `bun:test` | `checks.yml` → `runtime-http`, Node 22 and Node 24 legs only, with `RELKIT_TEST_DOCKER=1`          |
| `integrations/packages/cloudflare/tests/realtime-durable-object.test.ts`                                         | `bun:test`                 | `workers-runtime.yml`, nightly (`bun test integrations/packages/cloudflare/tests`); 20 runs, all passed |
| `packages/cli/tests/check-vercel-realtime.test.ts`, `packages/cli/tests/dev-reload/realtime-origin.test.ts`      | (CLI package suites)       | no workflow; `test:packages` only                                                                       |

The `runtime-http` log of run 46197526119 (Node 24 leg) shows the Redis module really runs: "cache, realtime and agent state pass on bun" and "… on node", both passed.

### Postgres suites: runner and workflow

All seven files in `integrations/packages/postgres/tests` use `bun:test`, and the harness `postgres-harness.ts` imports `SQL` from `"bun"`.

| Suite                                                                                               | Runner     | Runs in                                                                                   |
| --------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------- |
| `jobs-conformance.test.ts`, `events-conformance.test.ts`                                            | `bun:test` | `checks.yml` → `postgres-backend` (`bun run test:postgres`), Bun 1.3.10, `postgres:16-alpine` service |
| `jobs-crash.test.ts`, `schedules.test.ts`, `worker-modes.test.ts`, `events.test.ts`, `retry-policy.test.ts` | `bun:test` | same job                                                                                  |

No Postgres suite runs on Node. The `postgres-backend` job took 58 s on run 46197526119 and is required by the CI gate.

### What surprised

- **The newcomer workflows have never executed their job.** All 153 runs of the three newcomer workflows are skipped or held. None has a schedule, so even with credentials set they would run only on pull requests and on request.
- **Most realtime suites run in no workflow.** Only the Redis conformance module (on the Node legs of `runtime-http`) and the Durable Object test (nightly) run in CI. The three `*.bun.test.ts` runtime-RPC files are named by no script: `test:runtime-rpc` is a Vitest run over `tests/runtime-rpc`, and they are written for `bun test`.
- **The local provider already passes the realtime conformance suite**, in `packages/testing/tests/conformance/local-storage.test.ts`, but in process on Vitest and in no workflow. D7's "new module, the Redis pattern" is the cross-runtime form of a test that exists.
- **The Redis module runs twice and never on the Bun leg.** It spawns both Bun and Node itself, and runs only on the two Node legs, so its Bun case runs twice per CI run.
- **The `relkit` package's realtime Vitest project has coverage thresholds** (99 % lines, 94 % branches) that no CI run enforces.

## 1.2 Duration of each `runtime-http` leg

Three recent successful runs of `checks.yml`, 2026-11-28. Durations are in seconds, from the job's and each step's `startedAt` and `completedAt` in `gh run view <id> --json jobs`.

| Run                      | Event          | Bun 1.3.10 | Node 22 | Node 24 |
| ------------------------ | -------------- | ---------- | ------- | ------- |
| 46197526119 (`main`, #218) | `push`         | 120        | 163     | 135     |
| 46196774863 (release PR) | `pull_request` | 108        | 139     | 115     |
| 46191925310 (dependency PR) | `pull_request` | 134        | 172     | 163     |

Every leg finished in under three minutes; the slowest was Node 22 at 2 min 52 s. The job's timeout is 30 minutes.

Where the time goes, per step (seconds; Bun / Node 22 / Node 24):

| Step                                         | 46197526119  | 46196774863  | 46191925310  |
| -------------------------------------------- | ------------ | ------------ | ------------ |
| Set-up, checkout, toolchains                 | 14 / 6 / 17  | 6 / 5 / 9    | 6 / 8 / 6    |
| `bun install --frozen-lockfile`              | 9 / 12 / 10  | 13 / 14 / 13 | 15 / 11 / 12 |
| Build the packages the packed candidate needs | 62 / 90 / 63 | 57 / 74 / 54 | 72 / 94 / 88 |
| Serve one app through both runtime adapters  | 6 / 9 / 6    | 5 / 7 / 5    | 7 / 9 / 10   |
| The `api` template's HTTP suite              | 22 / 34 / 22 | 23 / 26 / 21 | 28 / 34 / 34 |
| Record and upload the metrics result         | 2 / 1 / 2    | 1 / 1 / 2    | 1 / 1 / 1    |
| Redis, Sentry and SQLite conformance (Node legs) | – / 8 / 10 | – / 9 / 8    | – / 10 / 8   |

The build is about half of every leg (47 % to 55 %). A `runtime-features` job with the same build would start from about 1.5 to 2 minutes before its first suite, which leaves roughly 6 minutes of the 8-minute budget of D7 for the suites of both changes.
