# Railway deploy to Core: evidence

The Railway tasks of section 3. `report.md` holds the baseline (1.1) and the other sections.

## 3.1 Schedule, path filter, nightly issue and sweep

Recorded on 2026-11-30. `.github/workflows/railway-newcomer.yml` now has:

- **Schedule.** `cron: "43 3 * * *"`, nightly, beside `pull_request` and `workflow_dispatch`.
- **Both images.** The deploy job is a matrix over `runtime: [bun, node]` with `fail-fast: false`. `scripts/walkthrough/create-to-railway.ts` takes `--runtime` and passes it to `scripts/railway-newcomer.ts`, which passes it to `relkit deploy init railway --runtime`. Before, the workflow ran the Bun image only. Each leg uploads `metrics-walkthrough-railway-<runtime>-<run id>`, which the metrics workflow's `metrics-walkthrough-*` pattern still downloads.
- **Path filter.** `pull_request.paths`: the workflow itself, `scripts/railway-newcomer.ts` and `scripts/railway-newcomer/**`, the walkthrough script and `scripts/walkthrough/support.ts`, `scripts/dev-readiness/packed-*.ts` (the packed candidate), `packages/cli/src/commands/deploy-*.ts` (the Railway target), `packages/cli/src/commands/build-*.ts` (the container build), `integrations/packages/postgres/**` and `templates/default/v1/api/**`.
- **Issue on a nightly failure.** Each leg has a step with `if: failure() && github.event_name == 'schedule'` that opens or comments on the issue "Railway newcomer test fails: `<runtime>` image", in the creation canary's way. Its body is the walkthrough's `note`, which holds `failureReason()`: the first `error RELKIT_*` line of the test's output, else its last line. A pull request run never reaches the step.
- **Sweep and its refusal.** A `sweep` job runs before the deploy matrix (`needs: sweep`), once per run, so the two legs do not race to delete the same project. It runs `bun scripts/railway-newcomer/sweep.ts`, which lists the projects of `RAILWAY_WORKSPACE` through `railway api` (`me.workspaces`, then `projects(workspaceId)`), fails before any deletion when one project's name does not start with `relkit-test-`, and deletes the `relkit-test-*` projects older than 24 hours with `railway delete --project <id> --yes`. It also refuses without `RAILWAY_WORKSPACE`, when the name matches no workspace or several, and when the workspace holds more than 100 projects (a partial page could hide a foreign project). A failed sweep skips both deploys; a nightly failure opens "Railway newcomer test fails: workspace sweep". The opt-in `if` is on the sweep job, so without `RELKIT_TEST_RAILWAY` both jobs are skipped as before.

Verification:

- `actionlint .github/workflows/railway-newcomer.yml` (1.7.12, with shellcheck): no findings.
- `tests/deployment/railway-sweep.test.ts` against a stubbed Railway client, 4 pass: it deletes only the test projects older than a day and keeps a recent one (the other leg's); it refuses and deletes nothing when the workspace holds `billing-api`; a name that only contains the prefix (`my-relkit-test-app`) counts as another project; an empty workspace deletes nothing.
- Each test was seen to fail with its behaviour broken: with the refusal disabled (`foreign.length > 99`), the two refusal tests failed; with the age check disabled (`now - created >= 0`), the deletion test failed. Both were restored and the file passes, with `tests/deployment/railway-newcomer.test.ts` (9 pass over the two files) and `tests/unit/walkthrough.test.ts` (4 pass).
- The issue step's text was run locally: a result whose note holds `error RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER` gives that note; a missing result gives the fallback sentence.

## 3.5 The guide against the test, step by step

Compared statically on 2026-11-30: `apps/docs/content/docs/modules/deployment/railway.mdx` against `scripts/railway-newcomer/project.ts`, `flow.ts` and `railway.ts`. Flags were checked against `railway <command> --help` (CLI 5.57.2 locally; CI pins 5.71.0).

| Test step (file)                                                                  | Guide before                                                     | Now                                                                                                            |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Create the `api` template from the candidate (`project.ts`)                       | "Start from an app that builds, such as `api`"                   | same                                                                                                           |
| `relkit add jobs --provider postgres`, `relkit add events --provider postgres`    | same commands through `bun run relkit`                           | same                                                                                                           |
| `relkit check`                                                                    | omitted                                                          | added after the two `add` commands                                                                             |
| `relkit deploy init railway --runtime <bun\|node>`                                | same, `--runtime node` described                                 | same                                                                                                           |
| `railway init --name relkit-test-<id> --workspace <ws> --json`                    | `railway init --name my-app`, no workspace                       | states `--workspace`, which the CLI requires outside a terminal                                                |
| `railway add --database postgres`                                                 | same                                                             | same                                                                                                           |
| `railway add --service web --variables 'DATABASE_URL=${{Postgres.DATABASE_URL}}'` | same                                                             | same                                                                                                           |
| `railway up --ci --service web`, then poll `/healthz` for 200 up to 300 s         | `railway up --service web`, "waits until `/healthz` answers 200" | `railway up --ci --service web`; says it exits after the build and that traffic starts once `/healthz` answers |
| `railway domain --service web`, `GET https://<host>/healthz` = 200                | same; body `{"status":"ready","live":true,"ready":true}`         | same; the body matches `packages/cli/src/commands/build-server-http.ts`                                        |
| `railway redeploy --service web --yes`; a job submitted before completes after    | redeploy described, no command                                   | names the command                                                                                              |
| `railway scale --service web <region>=2`; schedules run once per occurrence       | "with `railway scale`", no arguments                             | the full command with a region                                                                                 |
| `railway delete --project <id> --yes`                                             | omitted                                                          | new section "Remove the project"                                                                               |

Test-only steps the guide rightly leaves out: the probe service, vendoring the candidate tarballs and reinstalling from the public registry, the TCP proxy and the reads of the backend's tables, and the account token (`RAILWAY_API_TOKEN`) in place of `railway login`. Guide steps the test does not run: the generated GitHub workflow, the worker service with `RELKIT_WORKER_ROLE`, and `railway logs`.

Every command the guide's deploy path gives is now the command the test runs, apart from the names (`my-app`, the region). `bun scripts/user-text.ts` passes and Prettier formatted the page.

**Finding for the lead (not changed here):** the test adds `.relkit/generated/event-registry.d.ts` to the template's `tsconfig.json` because its probe defines event functions, and the `api` template lists only the route checks and the context registry. A newcomer who adds an event function after `relkit add events` meets the same gap; the guide adds no event function, so it is not a guide step.

## 3.4 Plan: one run against a deliberately broken candidate

Not run: it needs the credentials of 3.2. What the run must show is that a failing run reports its first `RELKIT_*` error line and deletes its project, so the break has to happen after `createProject`.

What the code does today, read statically:

- A failure inside `runNewcomerDeploy` deletes the project in its `finally` (`deleteProject` is the last call in the stub tests "deletes the project when the deploy fails" and "fails on a schedule occurrence…").
- The walkthrough's `failureReason()` looks for `error RELKIT_*` in the test's own output. A failure of the image build reaches that output: `railway up --ci` exits non-zero and the driver's error carries the last 30 lines of the build log. A failure at startup does not: the server's `RELKIT_*` record is in Railway's deploy logs, which the test never reads, and the test reports only "Timed out after 300 s waiting until HTTPS /healthz answers 200".

Plan:

1. Add a `break` input to `workflow_dispatch` (choice `none` or `local-durable-state`, default `none`), passed to both legs as `RELKIT_TEST_RAILWAY_BREAK`.
2. In `project.ts`, with `local-durable-state`, skip `relkit add jobs --provider postgres` and the Postgres assertion for jobs. The image then starts with the local filesystem provider and refuses with `RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER`, the failure the guide documents. First confirm `relkit check` still passes locally with that break, so the project is created.
3. In `flow.ts`, when the flow fails after `createProject`, read `railway logs --service web --lines 200` (non-streaming) through a new driver method and print it before `deleteProject`, so the first `RELKIT_*` line reaches the test's output. Add a stub test that a timed-out wait prints the logs and still deletes the project, seen to fail first. Check the server's startup record against `failureReason()`'s pattern `error RELKIT_[A-Z_]+` and widen the pattern if the record is JSON.
4. Push to a branch other than this pull request's, run `gh workflow run railway-newcomer.yml --ref <branch> -f break=local-durable-state`, and verify: each leg fails, its walkthrough note names `RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER`, its log shows `deleted after … s`, and the next run's sweep finds no project older than a day. A dispatched run opens no issue, by design. Record the run ID, then delete the branch.

The lead approved steps 1 to 3 on 2026-11-30; they are done (next section). Step 4 waits for the credentials.

### Steps 1 to 3, done

What was built differs from the plan in two places, both found by running the preparation locally:

- **The break is on events, not jobs.** Leaving jobs out fails `relkit check` (`RELKIT_PROVIDER_PROFILE_UNKNOWN` on the probe's job), and `relkit add jobs --provider local` is refused because the local jobs provider has no schedules (`RELKIT_JOB_CAPABILITY_UNSUPPORTED`). With the break, `project.ts` runs `relkit add jobs --provider postgres` and `relkit add events --provider local --profile postgres`. The profile keeps the name `postgres` because the probe's consumer names it.
- **The logs are read as JSON.** The built server writes the refusal as one JSON record: `"level":"error"`, `"message":"Provider startup failed"`, and the code under `fields.code`. `railway logs --json` keeps those attributes. `flow.ts` picks the first log line with a `RELKIT_*` code, preferring one that says `error`, and prints `Railway deploy logs: error <code>: <line>`, which `failureReason()` matches without a wider pattern. After that it prints the last 50 lines.

What changed:

- `railway-newcomer.yml`: `workflow_dispatch.inputs.break` (choice `none` or `local-durable-state`), passed to both legs as `RELKIT_TEST_RAILWAY_BREAK`. `actionlint` reports nothing.
- `project.ts`: `newcomerBreak()` (an unknown value stops the run), `backendCommands()` and `backendSelectionProblem()`. `scripts/railway-newcomer.ts` reads the break and prints it.
- `railway.ts`: the driver's `logs(service)`, through `railway logs --service <service> --lines 200 --json`.
- `flow.ts`: a failure after `createProject` prints the deploy logs, then the `finally` deletes the project. A failure to read the logs is printed and never replaces the original error.

Verification:

- `tests/deployment/railway-newcomer.test.ts`: two new stub tests. (1) A failed deploy reads the logs, then deletes the project, and `failureReason()` on the test's output returns the `RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER` line even though a warn line with another code comes first. (2) An unreadable log keeps the original error and still deletes the project. `tests/deployment/railway-newcomer-break.test.ts`: three tests for the break. All 14 tests of the three Railway files pass.
- Each new test failed with its behaviour broken, one break at a time, restored from a copy and compared with `cmp`: no log read on failure (both log tests fail); the printed line without the `error` prefix, and the first coded line taken instead of the error one (the first log test fails); the break keeping events on Postgres, the selection check accepting Postgres events under the break, and an unknown break ignored (each fails its break test).
- I ran `prepareNewcomerProject(…, "bun", undefined, "local-durable-state")` locally on the packed candidate, with no Railway calls. It passes `relkit check` and `relkit deploy init railway`. The configuration has `postgresJob` and `event: { "postgres": localEvent() }`, the Dockerfile sets `RELKIT_DURABLE_STATE=external`, and the build's guard is `localDurableProfiles = ["event:postgres"]`. Running that build with `RELKIT_DURABLE_STATE=external` answered `/healthz` with 503 and logged the error record described above.

## CI on the 3.1 commit: an intermittent canary failure, not this branch

Attempt 1 of run 46322958568 on `c112d1197` failed in "Creation canary / Create api from this branch on the latest Bun" (job 141535167575): the `api` template's test "createOrder invokes pricing" threw `RELKIT_UNEXPECTED_DEFECT`, and the CI Gate failed with it. It is intermittent and was there before this change:

- Attempt 2 of the same run, same commit and the same Bun 1.4.5, passed the job (141542519916): 6 pass, 0 fail.
- A local run of `bun scripts/creation-canary.ts --template api` at `c112d1197` on Bun 1.3.10 passed (6 pass).
- `main`'s nightly canary, which creates the template with the published `create-relkit@latest` (0.9.3) on Bun 1.4.5, failed the same test with the same code on 2026-11-27 (run 46010443413, job 140544278424) and passed on 2026-11-28 (46147171571) and 2026-11-29 (46266962680).
- The branch changes no code the template runs: against `main` it touches `@relkit/postgres` and the catalog tier in `create-relkit/package.json` only, and the `api` template uses no Postgres.

**Finding for the lead (not fixed here):** `invokeFunction` from `@relkit/testing`, on a function that calls a declared dependency (`createOrder` → `priceOrder`), sometimes fails with `RELKIT_UNEXPECTED_DEFECT` on Bun 1.4.5. It hits the published 0.9.3 as well. Finding the cause needs its own investigation.

## The api canary failure: cause and fix

The failure is order-dependent, not a Bun 1.4.5 change. The hidden cause, read from the failure's private details in a Linux container, was `TypeError: Function client "priceOrder" targets the wrong function`, thrown by `resolveDirectTarget` (`packages/relkit/src/engine/direct-target.ts`).

- `tests/integration/orders.route.test.ts` calls `createTestApplication`, which binds `priceOrder` to `orders.price-order`. That binding lives in a side table. The descriptor's own `id` stays `unbound.<uuid>`, because the template's functions have no authored `id`.
- When `tests/unit/orders.function.test.ts` runs later in the same `bun test` process, the dependency client resolves the bound identity, `orders.price-order`. `resolveDirectTarget` then compared that with the raw `source.id`, saw a mismatch and threw. The engine reported it as `RELKIT_UNEXPECTED_DEFECT`.
- Whether the unit file runs after the integration file depends on directory read order. On ext4 that order changes with the directory, which explains why it failed on some CI runs only. In a Linux container the copied project fails every time, on Bun 1.4.5 (25/25) and on 1.3.10. On macOS the full run happens to order the files the other way, but `bun test ./tests/integration/orders.route.test.ts ./tests/unit/orders.function.test.ts` fails there too.

Fix: `resolveDirectTarget` compares `getDescriptorIdentity(source)` and returns `canonicalTarget(source)`, as `resolveTarget` already does for the top-level target. Regression test: `packages/relkit/tests/engine/direct-target-bound-identity.test.ts`, which fails before the fix with the same code. Changeset: `.changeset/direct-call-bound-identity.md` (`relkit` patch). After the same change was applied to the packed `dist` in the container, the copied project passed 15 of 15 runs.

Local proof on this machine, all on Bun 1.4.5:

| Check                                                                                                                                | Before the fix | After the fix                       |
| ------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ----------------------------------- |
| `bun test ./tests/integration/orders.route.test.ts ./tests/unit/orders.function.test.ts` in a packed `api` project on macOS, 20 runs | 20 of 20 fail  | 20 of 20 pass                       |
| Full `bun test` of the packed project in a Linux container (`oven/bun:1.4.5`, 1 CPU), where the files run in the failing order       | 25 of 25 fail  | 20 of 20 pass                       |
| `bun scripts/creation-canary.ts --template api` on macOS, 20 runs                                                                    | not run        | 20 of 20 pass (6 pass, 0 fail each) |
| Regression test, 20 runs                                                                                                             | fails          | 20 of 20 pass                       |

The macOS canary orders the files so that it passed before the fix as well. The two forced-order rows above are the ones that prove the fix. The full `relkit` suite passes: 1881 tests under vitest, and `dev-module-reload.bun.test.ts` (3 tests) under `bun test`. The `relkit` typecheck passes too.

## 3.3 Three runs on both images, with the signed-in CLI

Run on 2026-11-30 under the owner's decision 7 (three runs, the signed-in `railway` CLI on the development machine). Command, once per image and run, from the packed candidate of commit `b3bb4bd19` plus this phase's script changes (the candidate's packages are unchanged by them):

`bun scripts/walkthrough/create-to-railway.ts --runtime <bun|node> --artifacts <packed release> --workspace <workspace ID>`

Railway CLI 5.57.2, workspace "Mustafa Elsayed's Projects" (the owner's own; it holds two other projects, so the CI sweep would refuse it, which is why the local run does not sweep). The run ID is the project's suffix. Times are UTC; the timings are seconds from the start of the deploy, and "reported" is the walkthrough's `seconds` (creation and install plus time until HTTPS answers).

| Run | Image | Run ID (project `relkit-test-…`) | Started  | Ended    | Result | Created (s) | Deployed | Reachable | After restart | Two instances | Deleted | Reported s |
| --- | ----- | -------------------------------- | -------- | -------- | ------ | ----------- | -------- | --------- | ------------- | ------------- | ------- | ---------- |
| 1   | Bun   | `mx3hydi1`                       | 16:43:01 | 16:47:08 | passed | 40          | 57       | 61        | 139           | 199           | 200     | 101        |
| 1   | Node  | `mx3i3pd5`                       | 16:47:10 | 16:52:08 | passed | 87          | 69       | 73        | 146           | 204           | 206     | 160        |
| 2   | Bun   | `mx3ia58m`                       | 16:52:10 | 16:57:09 | passed | 31          | 75       | 78        | 198           | 261           | 263     | 109        |
| 2   | Node  | `mx3igl4l`                       | 16:57:11 | 17:01:10 | passed | 32          | 53       | 57        | 139           | 199           | 201     | 89         |
| 3   | Bun   | `mx3ilqsp`                       | 17:01:11 | 17:05:10 | passed | 33          | 57       | 61        | 135           | 197           | 199     | 94         |
| 3   | Node  | `mx3iqwd0`                       | 17:05:12 | 17:11:11 | passed | 118         | 61       | 66        | 170           | 231           | 236     | 184        |

Every run proved HTTPS, jobs and events, schedules across a restart and with two instances (one run per occurrence), then deleted its project. The reported time ranges from 89 s to 184 s, well under the 15 minutes of the requirement; the spread comes from the local install of the candidate (31 to 118 s).

**Finding: `railway delete` schedules the deletion.** After each run `railway list` still showed the project. The API shows why: `deletedAt` is set 48 hours ahead (for `mx3hydi1`, `2026-12-02T16:47:02Z`), and the project's services have no deployment left, so nothing runs or bills for compute; only the Postgres volume waits for the removal. The CLI's help says the same ("Project deletion is scheduled by Railway"). So "nothing is left" is checked through the API, not `railway list`: after the runs, every `relkit-test-*` project of the workspace has `deletedAt` set and no deployment (seven projects, including the 3.4 run below), and the two other projects are untouched.

The CI sweep listed those projects as live and would have deleted them again after a day. It now reads `deletedAt` and leaves a project whose deletion is scheduled alone (`scripts/railway-newcomer/sweep.ts`). A new stub test, "leaves alone a test project whose deletion is already scheduled", failed with the skip removed and passes with it; the live sweep client, run against the workspace, returned `deletedAt` for each project and refused the workspace for its two other projects without deleting anything.

## 3.4 One run against the deliberately broken candidate

Step 4 of the plan, run locally instead of on a branch (decision 7): `RELKIT_TEST_RAILWAY_BREAK=local-durable-state bun scripts/walkthrough/create-to-railway.ts --runtime bun …`, 17:11:25 to 17:18:12 UTC on 2026-11-30, project `relkit-test-mx3iywm4`.

- The test printed `Deliberately broken candidate: local-durable-state`, created the project, and the image deployed after 49 s.
- The server refused to start, and the test printed the first coded line of the deploy logs: `Railway deploy logs: error RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER: {"message":"Provider startup failed",…,"component":"runtime.provider",…}`.
- The wait ended with `Timed out after 300 s waiting until HTTPS /healthz answers 200`, the `finally` deleted the project (`deleted after 361 s`) and the walkthrough exited 1.
- The walkthrough's result has `outcome: "failed"` and a note that starts `The Railway newcomer test failed on the bun image (exit 1): Railway deploy logs: error RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER`, which is the text the nightly issue step posts.
- The project has `deletedAt` set and no deployment.
