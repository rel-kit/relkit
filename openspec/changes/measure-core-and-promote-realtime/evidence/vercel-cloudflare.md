# Vercel and Cloudflare deploy tests: evidence

The tasks of section 4. `report.md` holds the baseline, and `railway.md` the Railway work this section copies.

## 4.1 Schedule, path filter, nightly issue and sweep

Recorded on 2026-11-30. Both workflows now have the shape of `railway-newcomer.yml`:

- **Schedule.** `vercel-newcomer.yml` runs at `13 4 * * *` and `cloudflare-newcomer.yml` at `33 4 * * *`, nightly and after the Railway run (`43 3`), beside `pull_request` and `workflow_dispatch`.
- **Path filter.** Each `pull_request.paths` lists the workflow, its script and directory, `scripts/newcomer-sweep/**`, `scripts/railway-newcomer/**` (the shared project preparation, probe and backend reader), `scripts/dev-readiness/packed-*.ts`, `packages/cli/src/commands/deploy-*.ts` and `build-*.ts`, `integrations/packages/postgres/**` and `templates/default/v1/api/**`. Vercel adds `packages/cli/src/commands/check-vercel-*.ts`. Cloudflare adds `scripts/vercel-newcomer.ts` (it imports the database admin from it), `scripts/runtime-http-suite.ts` (the pinned wrangler), `packages/cli/src/commands/check-workers-*.ts` and `integrations/packages/cloudflare/**`.
- **Issue on a nightly failure.** The test step now tees its output to a log. A step with `if: failure() && github.event_name == 'schedule'` opens or comments on "Vercel newcomer test fails" or "Cloudflare newcomer test fails", with the first `error RELKIT_*` line of the log, else its last non-empty line, as the Railway walkthrough's `failureReason()` does. A failed sweep opens "… newcomer test fails: team sweep" or "… account sweep". A pull request run never reaches either step.
- **Sweep and its refusal.** A `sweep` job runs before the deploy (`needs: sweep`). The opt-in `if` moved to it, so without the variable both jobs are skipped as before.
  - `scripts/vercel-newcomer/sweep.ts` lists the projects of `VERCEL_TEAM_ID` (`GET /v9/projects?limit=100`), fails before any deletion when one name does not start with `relkit-test-`, and deletes the test projects older than 24 hours (`DELETE /v9/projects/<id>`, which removes deployments, cron jobs and variables). It refuses without `VERCEL_TEAM_ID` and when the list has a next page.
  - `scripts/cloudflare-newcomer/sweep.ts` lists the account's Workers (`GET /accounts/<id>/workers/scripts`) and queues (`GET /accounts/<id>/queues`, every page), fails before any deletion when one Worker or queue lacks the prefix, then for those older than 24 hours detaches each consumer of a queue, deletes the Worker with `force=true` (its Durable Object namespaces go with it) and deletes the queue, the order of the test's own `finally`.
  - Both then sweep the per-run databases on their Postgres server (`scripts/newcomer-sweep/databases.ts`). Postgres records no creation time, so `databaseAdmin().create` now stamps each database with `comment on database … is 'relkit-test created <ISO time>'`. The sweep drops the `relkit_test_*` databases stamped more than a day ago and keeps, and names, one without a stamp (made before this change).
  - The REST endpoints and fields were checked against Cloudflare's API reference (queues list, consumer delete, scripts list and delete with `force`) and against the Vercel driver the test already uses.

Verification:

- `actionlint .github/workflows/vercel-newcomer.yml .github/workflows/cloudflare-newcomer.yml` (1.7.12, with shellcheck): no findings.
- `tests/deployment/newcomer-sweep.test.ts`, against stubbed Vercel, Cloudflare and Postgres clients, 5 pass: Vercel deletes only the test project older than a day, keeps a recent one and one just under a day, and drops only the database stamped more than a day ago; Vercel refuses with `my-relkit-test-app` in the team and deletes and drops nothing; Cloudflare detaches, deletes the old Worker, then its queue, in that order, and keeps the recent pair; Cloudflare refuses with a foreign Worker and with a foreign queue, deleting and dropping nothing; empty team and account delete nothing. With `vercel-newcomer.test.ts`, `cloudflare-newcomer.test.ts`, `railway-sweep.test.ts` and `vercel-deploy-url.test.ts`: 20 pass over five files.
- Each test was seen to fail with its behaviour broken, one break at a time, then restored: the Vercel refusal off (`foreign.length > 99`); the Vercel age check off (`>= 0`); the Cloudflare refusal off; queues left out of the Cloudflare refusal; the Cloudflare age check off; no consumer detached; the database age check off; an unstamped database treated as created at time 0. Each made its test fail (the database breaks failed both sweep-and-keep tests).
- The live database client ran against a throwaway Postgres 14 on this machine: `databaseAdmin().create("relkit_test_live_a")` stamped the database; `postgresSweepClient` listed it and an unstamped `relkit_test_unstamped` (not `other_db`); a sweep at the current time dropped nothing; a sweep 25 hours later dropped `relkit_test_live_a` and kept the unstamped one.
- The issue steps' text was run locally: a log with a warn line and then `error RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER` gives the error line; a log ending in a timeout gives that line; a missing log gives the fallback sentence.
- Not proved here: the live Vercel and Cloudflare REST clients, which need the accounts of 4.2.

## 4.4 The Vercel guide against the test, step by step

Compared statically on 2026-11-30: `apps/docs/content/docs/modules/deployment/vercel.mdx` against `scripts/vercel-newcomer.ts`, `scripts/vercel-newcomer/project.ts`, `flow.ts` and `vercel.ts`. Flags were checked against `vercel <command> --help` of CLI 65.11.0, the version the test pins.

| Test step (file)                                                                                 | Guide before                                                                       | Now                                                                                                                        |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Create the `api` template from the candidate (`project.ts`)                                      | "Start from an app that builds, such as `api`"                                     | same                                                                                                                       |
| `relkit add jobs --provider postgres`, `relkit add events --provider postgres`                   | same                                                                               | same                                                                                                                       |
| `relkit check`, `relkit deploy init vercel`                                                      | same                                                                               | same                                                                                                                       |
| `relkit build --target vercel` locally, "fail here first"                                        | omitted                                                                            | optional local build with the remote command, `--runtime node --target vercel`                                             |
| Per-run database on a reachable Postgres server (`databaseAdmin`)                                | "a Postgres database that Vercel's functions can reach"                            | same                                                                                                                       |
| Create the project (REST), deployment protection off                                             | `vercel link`                                                                      | `vercel link`; says to open the production domain, since the default Deployment Protection covers the deployment's own URL |
| `DATABASE_URL` and `CRON_SECRET`, encrypted, production target                                   | `vercel env add DATABASE_URL production`                                           | `vercel env add DATABASE_URL --environment production`, the form CLI 65.11.0 documents                                     |
| `vercel deploy --prod --yes`                                                                     | `vercel deploy --prod`                                                             | same; adds `--yes` for a run without a terminal and that the production domain is printed last                             |
| `GET /healthz` = 200 within 180 s                                                                | `curl https://<your-domain>/healthz`, the ready body                               | same                                                                                                                       |
| `POST /probe/jobs`, `/probe/events` with an `Origin` header                                      | Troubleshooting: scripts must set `Origin`                                         | same                                                                                                                       |
| Jobs and events complete within 180 s                                                            | "within seconds; anything left runs on the next cron call"                         | same                                                                                                                       |
| Vercel Cron claims a new occurrence within 240 s                                                 | "Vercel Cron runs only on production deployments"                                  | same                                                                                                                       |
| Two concurrent cron calls with the secret answer 200, a wrong secret 401, one run per occurrence | "refuses every caller without it"; overlapping calls never run an occurrence twice | adds both `curl` calls to check the endpoint                                                                               |
| Delete the project, drop the database                                                            | omitted                                                                            | new section "Remove the project": `vercel project delete my-app --confirm-name my-app`                                     |

Test-only steps the guide rightly leaves out: the probe service, vendoring the candidate tarballs and reinstalling from the public registry, the reads of the backend's tables, and the access token in place of `vercel login`. Guide steps the test does not run: the generated GitHub workflow, `RELKIT_VERCEL_DRAIN_AFTER_REQUEST` and the realtime limits.

`bun scripts/user-text.ts` passes and Prettier formatted the page. The finding of 3.5 holds here too: the test adds `.relkit/generated/event-registry.d.ts` to the template's `tsconfig.json` for its event functions.

## 4.5 What the Cloudflare guide says it waits for

The Labs callout said the target and the Workers runtime stay Labs "until the Cloudflare newcomer deploy test passes in CI". Design D14 and the `deployment-targets` delta say more: the target deploys the Workers runtime (Tier 2, Labs) and `@relkit/cloudflare` (Labs, not reviewed), a target is not Core while either is Labs, and the three move together in a later change. The callout now says that, and that the test, which runs nightly, must also pass on three different days. `bun scripts/user-text.ts` passes.

The Vercel part of 4.5, the move to Core, is deferred: it needs the three passing runs of 4.3.

## 4.3 Three runs each, with the signed-in CLIs

Run on 2026-11-30 under the owner's decision 7, from the same packed candidate as the Railway runs (`railway.md`, 3.3), one run at a time per provider. Times are UTC. The run ID is the suffix of the project, Worker and database names (`relkit-test-<run ID>`, `relkit_test_<run ID>`).

**Accounts and databases.** Vercel: the owner's team `cipay` (Pro), because the probe's schedule runs every minute and Vercel Cron runs more often than daily only on Pro; the owner's personal Hobby scope would refuse the deploy. Cloudflare: the owner's account (Workers Free). Each provider got one throwaway Neon project created with `neonctl` on the free plan, `relkit-test-vercel` and `relkit-test-cloudflare` (Postgres 18, `aws-us-east-1`); its owner role may create databases, so each run made and dropped its own database there. Both Neon projects were deleted after the runs.

**Signed-in CLIs.** Both scripts already accepted a signed-in CLI: the Vercel token comes from `VERCEL_TOKEN` or the CLI's stored `vercel login` session, and wrangler uses `CLOUDFLARE_API_TOKEN` or the `wrangler login` session. Both paths are now proved against stubs (`tests/deployment/newcomer-signed-in-cli.test.ts`, 5 tests, each seen to fail with the behaviour broken): the stored session is used when `VERCEL_TOKEN` is unset, `VERCEL_TOKEN` wins over it, there is no token without either, and a wrangler session counts as signed in while "You are not authenticated" or a failing wrangler does not. `vercelToken()` and `cloudflareDriver()` take those seams as parameters with the old defaults.

### Vercel

| Run | Run ID     | Started  | Ended    | Result | Deployed | Reachable | Jobs and events | Scheduled | Exactly once | Deleted |
| --- | ---------- | -------- | -------- | ------ | -------- | --------- | --------------- | --------- | ------------ | ------- |
| 0   | `mx3hzy7a` | 16:44:15 | 16:50:40 | failed | 83       | —         | —               | —         | —            | 269     |
| 1   | `mx3icv44` | 16:54:18 | 16:56:16 | passed | 33       | 39        | 47              | 74        | 75           | 77      |
| 2   | `mx3ifdv7` | 16:56:16 | 16:58:51 | passed | 47       | 50        | 54              | 111       | 112          | 115     |
| 3   | `mx3iip6w` | 16:58:51 | 17:03:24 | failed | 34       | —         | —               | —         | —            | 221     |
| 4   | `mx3j0t0v` | 17:12:55 | 17:15:35 | passed | 36       | 40        | 43              | 111       | 113          | 116     |
| 5   | `mx3j4838` | 17:15:35 | 17:17:19 | passed | 47       | 47        | 55              | 56        | 57           | 59      |
| 6   | `mx3j6gsq` | 17:17:19 | 17:20:20 | passed | 47       | 50        | 58              | 106       | 107          | 110     |
| 9   | `mx3jdscc` | 17:23:01 | 17:25:30 | passed | 32       | 39        | 41              | 99        | 100          | 102     |
| 10  | `mx3jgz9v` | 17:25:30 | 17:30:07 | failed | 34       | —         | —               | —         | —            | 233     |
| 21  | `mx3ktiyy` | 18:03:15 | 18:06:44 | passed | 33       | 37        | 40              | 130       | 131          | 134     |
| 22  | `mx3ky0cj` | 18:06:44 | 18:09:28 | passed | 36       | 42        | 44              | 81        | 83           | 85      |
| 23  | `mx3l1jfl` | 18:09:28 | 18:12:34 | passed | 33       | 36        | 40              | 113       | 114          | 117     |
| 24  | `mx3l5i5v` | 18:12:34 | 18:15:22 | passed | 33       | 39        | 42              | 90        | 91           | 94      |

Runs 7, 8, 11, 12 and 25 were not started or were stopped during the local preparation, before anything was created. Runs 22, 23 and 24 are the three runs of 4.3: the latest three, consecutive, on the final code. Between runs, ten diagnostic deploys of the same flow all passed: five reused one prepared project and five prepared their own. An eleventh stopped in the local preparation when `relkit check` failed on a loaded machine, before anything was created.

The three failed runs all timed out waiting for `/healthz`. Run 3 and run 10 now name what it answered, through a change made after run 0: `Timed out after 180 s waiting until HTTPS /healthz answers 200. https://relkit-test-…vercel.app/healthz last answered: 503 {"type":"about:blank","title":"Service Unavailable","status":503,"detail":"The server failed to start; read the function logs."}`. The generated entry (`deploy-init-vercel-entry.ts`) answers that when importing or activating the built server throws, and it retries the activation on every request, so the deployment kept failing for three minutes. The cause is not known:

- The same entry and build, run on Node 24 locally with the same Neon server and a fresh database, answered `/healthz` 200 after about 4.6 s in six cold starts out of six.
- The function's runtime logs would name the cause. Run 10 tried to read them (`GET /v1/projects/<id>/deployments/<id>/runtime-logs`) and the request did not answer within 15 s; on the passing diagnostic runs it answered at once. The read now waits up to 45 s.

What changed in the test:

- `scripts/vercel-newcomer/flow.ts`: the `/healthz` wait names its last answer, and a failure after the deploy prints the function's runtime logs through `printFailureLogs`, led by `Vercel function logs: error RELKIT_…`, the line the workflow's issue step picks; a failure to read the logs is printed and never replaces the original error. `printFailureLogs` (`scripts/railway-newcomer/failure-logs.ts`) is the Railway flow's log printer, moved so both use it. The driver has `logs(projectId)`.
- `tests/deployment/vercel-newcomer.test.ts`, three new stub tests, each seen to fail with its behaviour broken: the last answer and the first `RELKIT_*` log line are printed, then the project and database deleted; unreadable logs keep the original error; a failure before the deploy reads no logs.

Every run deleted what it created: after the runs the team lists only its two other projects, and the Neon server holds no `relkit_test_*` database.

**The hunt for the cause, and its bound.** After run 10 the driver's `logs()` reads the deployment's stored runtime records through `vercel logs --project <id> --since 30m --json` (CLI 65.11.0) instead of the streaming endpoint; a diagnostic deploy read them in 2.8 s. The official runs then repeated until the failure came back, so its logs would be printed, with the lead's bound of ten consecutive passing deploys since the last failure, because each deploy uses the owner's paid team. The bound was reached without the failure: five diagnostic deploys that prepared their own project, one deploy that checked the log read, and runs 21 to 24.

| Deploys of the flow                                        | Failed with "The server failed to start" |
| ---------------------------------------------------------- | ---------------------------------------- |
| Official runs 0 to 10, before the log capture              | 3 of 9                                   |
| Diagnostic deploys between them                            | 0 of 5                                   |
| After the log capture (diagnostics, log check, runs 21–24) | 0 of 10                                  |
| All                                                        | 3 of 24                                  |

Nothing in the product changed between the two halves, so the drop is not a fix. What is now in place for the next failure, on the nightly runs too: the timeout names the last `/healthz` answer, and the test prints `Vercel function logs: error RELKIT_…` and the last 50 runtime records before it deletes the project.

**Decision (design, decision 8):** Vercel stays Labs. The three latest runs pass, but 3 of 24 deployments did not start and the cause is not known, which is the case D4 is there to catch.

### Cloudflare

| Run | Started  | Ended    | Result | Deployed | Reachable | Jobs and events | Scheduled | Exactly once | Deleted |
| --- | -------- | -------- | ------ | -------- | --------- | --------------- | --------- | ------------ | ------- |
| 1   | 17:03:24 | 17:17:38 | passed | 142      | 176       | 190             | 729       | 729          | 748     |
| 2   | 17:17:38 | 17:30:05 | passed | 58       | 61        | 80              | 685       | 685          | 695     |
| 3   | 17:30:05 | 17:47:54 | failed | 58       | 92        | 111             | —         | —            | 1025    |
| 4   | 17:49:51 | 17:50:35 | failed | —        | —         | —               | —         | —            | —       |
| 5   | 17:51:16 | 18:03:45 | passed | 58       | 68        | 91              | 679       | 679          | 691     |
| 6   | 18:05:43 | 18:18:03 | passed | 72       | 106       | 126             | 650       | 650          | 662     |
| 7   | 18:18:03 | 18:32:13 | passed | 47       | 72        | 92              | 774       | 774          | 785     |

Runs 5, 6 and 7 are the three runs of 4.3: consecutive, on the final code (the 20-minute wait). The two failures have different causes, and neither is in RelKit:

- **Run 3: the Cron Trigger took more than 15 minutes.** The Worker deployed, answered and ran jobs and events through the queue, but no schedule occurrence was claimed within the 900 s the test waited. In the passing runs the first two occurrences took 679 to 729 s after the deploy, close to that limit. Cloudflare documents that a change to Cron Triggers can take up to 15 minutes to propagate, and the test needs two occurrences after that. The wait is now 1 200 s (`scripts/cloudflare-newcomer/flow.ts`), and the workflow's 45-minute job limit still covers it. Two stub tests, both seen to fail with the wait back at 900 s: a Cron Trigger that starts firing after 16 minutes passes, and one that never fires fails after 1 200 s and still deletes everything.
- **Run 4: the local preparation timed out on a loaded machine.** It stopped 44 s in, before anything was created in Cloudflare: `relkit add jobs --provider postgres` failed with `RELKIT_EVALUATOR_TIMEOUT: Evaluator exceeded 10000ms and was killed`. That was the first evaluation of a freshly installed project while an unrelated project's test suite kept the machine's load average between 8 and 12; at that load a full `relkit check` of a prepared project took 8.6 to 9.7 s three times in a row. The evaluator's 10 s budget did what it is for, so the product is unchanged; in the other four runs the whole preparation took 46 to 98 s, and the rerun right after (run 5) passed. The test's `run()` now keeps the end of a failed command's output, so a failure like this names its `RELKIT_*` code in the test's own error (`tests/deployment/newcomer-run.test.ts`, seen to fail without the change).

Every Cloudflare run deleted what it created: after the runs the account holds only its six other Workers and no queue, and the Neon server holds no `relkit_test_*` database.
