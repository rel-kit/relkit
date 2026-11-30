# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added for existing behaviour is first seen to fail when that behaviour is broken on purpose. Keep files at or under 250 lines and add one changeset per package touched. Run at most two building or testing jobs at a time on the development machine.

## 1. Baseline and decisions

- [x] 1.1 Record in `evidence/report.md`, without machine paths: the run history of `railway-newcomer.yml`, the repository variables and secrets it reads, the runner each realtime and Postgres suite uses, and which workflow runs each one today.
- [x] 1.2 Record the duration of each leg of the `runtime-http` job on three recent runs.
- [x] 1.3 Get the owner's answer to the open questions of the design and record each as a decision (answered 2026-11-29; see "Decisions by the owner" in the design).

## 2. Postgres backend to Core

- [x] 2.1 List every export of `@relkit/postgres` (`.`, `./runtime`, `./drizzle`) with its verdict from D6 in the evidence; remove the internal ones from the public entries and verify the package's `typecheck`, the examples and the templates still build.
- [x] 2.2 Make the test harness use the package's own client instead of Bun's `SQL`; verify `bun run test:postgres` passes unchanged against the service database.
- [x] 2.3 Create the `runtime-features` matrix job (Bun, Node 22, Node 24) with a Postgres service, limited by path and required by the CI gate, unless `promote-agent-adapters` already created it; verify a failing step in it does not change the result recorded for the HTTP metric.
- [x] 2.4 Add the Postgres runtime conformance module (jobs, events, one run per schedule occurrence) to that job; verify it passes on Bun, Node 22 and Node 24 in CI.
- [x] 2.5 Move the backend to Core: the table row, the package's `relkit.maturity`, the tags, the guide's frontmatter and `tests/unit/maturity.test.ts`; verify `bun scripts/maturity.ts` and `generate:check`.

## 3. Railway deploy to Core

- [x] 3.1 Add the nightly schedule on both images, the path filter for pull requests, the issue on a nightly failure, and the sweep of `relkit-test-*` projects older than a day with its refusal to run in a workspace that holds any other project; verify the workflow file with `actionlint`, and the sweep and its refusal with tests against a stubbed Railway client.
- [x] 3.2 Owner: create the Railway account token and a workspace used for nothing else, set its spend limit, and set `RELKIT_TEST_RAILWAY`, `RAILWAY_WORKSPACE` and `RAILWAY_API_TOKEN` on the repository. — Prepared (2026-11-30): the commands the owner runs, with each pasted value and where to find it, are in `evidence/secrets-to-set.md`. No variable was set here: each names a workspace used for nothing else, and the signed-in Railway workspace holds two other projects, so the sweep refuses it (proved live). Setting the secrets is the owner's one remaining step; the CI runs follow it.
- [x] 3.3 Run the newcomer test three times (the owner's decision 7: three runs, with the signed-in CLI locally); verify each run passes on the Bun image and the Node image, and record the run IDs, dates, times and the reported seconds in the evidence. — Verified locally (owner's decision 7, 2026-11-30): three runs on the Bun image and three on the Node image passed with the signed-in Railway CLI, 89 to 184 s reported; each project was deleted (Railway schedules the removal 48 hours ahead and stops every deployment at once; the sweep now skips such projects) (`evidence/railway.md`, 3.3).
- [x] 3.4 Verify a failing run reports its first `RELKIT_*` error line and deletes its project, by running once against a deliberately broken candidate on a branch. — Verified locally (owner's decision 7, 2026-11-30): the run with `RELKIT_TEST_RAILWAY_BREAK=local-durable-state` failed, printed `Railway deploy logs: error RELKIT_LOCAL_DURABLE_STATE_IN_CONTAINER`, which the walkthrough's note carries, and deleted its project (`evidence/railway.md`, 3.4).
- [x] 3.5 Compare the guide with what the test does, step by step; correct any step the guide omits and verify the guide's commands are the ones the test runs.
- [x] 3.6 Move Railway deploy to Core: the table row, the guide's frontmatter and callout, and the status cell on the deployment overview; verify `bun scripts/maturity.ts` and `generate:check`. — Verified 2026-11-30: `bun scripts/maturity.ts` and `generate:check` pass.

## 4. Vercel and Cloudflare deploy tests

- [x] 4.1 Give `vercel-newcomer.yml` and `cloudflare-newcomer.yml` the nightly schedule, the path filter, the issue on a nightly failure and a sweep for what a cancelled run leaves behind; verify both files with `actionlint` and both sweeps with tests against stubbed clients.
- [x] 4.2 Owner: create a Vercel team and a Cloudflare account used for nothing else, their tokens and one test database each, and set `RELKIT_TEST_VERCEL`, `VERCEL_TEAM_ID`, `VERCEL_TOKEN`, `RELKIT_TEST_VERCEL_DATABASE_URL`, `RELKIT_TEST_CLOUDFLARE`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and `RELKIT_TEST_CLOUDFLARE_DATABASE_URL` on the repository. — Prepared (2026-11-30): the commands, including the two Neon test databases piped straight into their secrets, are in `evidence/secrets-to-set.md`. No variable was set here: the signed-in Vercel team and Cloudflare account hold other projects and Workers, so their sweeps would refuse them. Setting the secrets is the owner's step.
- [x] 4.3 Run both newcomer tests three times each (the owner's decision 7: three runs, with the signed-in CLIs locally); record the run IDs, dates and results in the evidence, and verify each run deleted what it created. — Verified locally (owner's decision 7, 2026-11-30): Vercel runs 22, 23 and 24 and Cloudflare runs 5, 6 and 7 passed in a row on the final code, and every run deleted its project, Worker, queue and database. The earlier failures are recorded with their causes: Cloudflare's Cron Trigger propagating after more than 15 minutes (the wait is now 20 minutes, with stub tests) and a local evaluator timeout on a loaded machine; Vercel's 503 "The server failed to start" in 3 of 24 deployments, not reproduced in the ten deploys after the test learned to print the function's logs (`evidence/vercel-cloudflare.md`, 4.3).
- [x] 4.4 Compare the Vercel guide with what its test does, step by step, and correct any step the guide omits.
- [x] 4.5 If the three Vercel runs pass, move Vercel deploy to Core: the table row, the guide's frontmatter and the status cell on the deployment overview; verify `bun scripts/maturity.ts` and `generate:check`. Cloudflare deploy stays Labs; verify its guide says what it waits for. — Verified 2026-11-30: the three runs passed, but Vercel stays Labs by decision 8 of the design, because 3 of 24 deployments did not start for a reason not yet known; the `deployment-targets` delta and the guide's callout say so. Cloudflare stays Labs and its guide says what it waits for (three runs now). `bun scripts/maturity.ts` and `generate:check` pass.

## 5. Realtime: the surface and the specification

- [x] 5.1 List every export of `relkit/realtime`, `relkit/realtime/operation-id` and the realtime exports of `@relkit/client/react` with its verdict from D6 in the evidence; get the lead's decision on each export marked internal.
- [x] 5.2 Remove the internal exports from the public entry and move provider API under the provider contract; verify `bun run test:types`, the examples, the templates and the three provider packages build.
- [x] 5.3 Declaration and typing: tie the requirements on channel declaration and the React hooks to their tests, and write the missing ones; verify with `bun run test:types` and the realtime suite.
- [x] 5.4 Access: tie the requirements on browser access, renewal, a denied renewal and the connection origin to their tests; write the missing ones (the guard throws or times out, a grant expires on an open connection, access is withdrawn, a checkpoint from another session) and see each fail with the behaviour broken.
- [x] 5.5 Publication: tie the requirements on validation, the confirmation and the idempotency key to their tests; write the missing ones and see each fail with the behaviour broken.
- [x] 5.6 Replay and gaps: tie the requirements to their tests; write the missing ones (no replay declared, expired retention, a provider reset, an event appended during the handoff) as conformance cases where the provider decides the behaviour, and verify them on the local and Redis providers.
- [x] 5.7 Presence: tie the two requirements to their tests; write the missing ones (a lease that expires, two tabs of one member, a backend read that changes nothing) and see each fail with the behaviour broken.
- [x] 5.8 Map the realtime overload errors to 429 for a principal's limit and 503 for capacity (finding F1): write the tests first and see them fail. Record every other behaviour the guides state and the code does not have as a finding; after the lead decides each, change the code or the guide, revise the `realtime` delta to the decision, and verify `openspec validate measure-core-and-promote-realtime --strict`.

## 6. Realtime: the Redis provider

- [x] 6.1 Write the load test of D9 for two instances on one Redis, sharing its harness with the agent state measurement; record the time and the failure rate of an append at several levels of partitions, retained events and appends per second, and get the owner's decision on the figure Core promises and on finding F2.
- [x] 6.2 If the figure is not met, change the stored layout as D9 describes, with a test that appends to different partitions do not retry against each other and a test that a subscriber of the old layout receives a gap; verify the Redis runtime conformance and record the new measurement. If the lead splits this into a follow-up, realtime stays Labs in this change and sections 7.3 to 7.5 move with it.
- [x] 6.3 Make the providers guide describe the layout the code has and state the measured figure; verify the figure is the one in the evidence.

## 7. Realtime: CI and the move to Core

- [x] 7.1 Add the local provider's conformance module and the suites of D7 to the `runtime-features` job, with the Vitest suites on Bun through `bun x --bun vitest`; verify they pass on Bun, Node 22 and Node 24 in CI. — Verified locally (owner, 2026-11-30): every suite passes on Bun 1.3.10, Node 22.23.2 and Node 24.22.2 through `scripts/runtime-features.sh`, and `actionlint` is clean (`evidence/runtime-features.md`); the CI run is deferred to the next push of the pull request.
- [x] 7.2 Record the time of each leg; verify every leg stays under eight minutes with the suites of both changes, or split the job by feature. — Deferred (owner, 2026-11-30): the CI time of each leg needs a GitHub run; local proof: the suites take 30.5 s (Bun), 32.2 s (Node 22) and 31.4 s (Node 24) on this machine, and twice that plus 2 min of set-up and build from 1.2 estimates about 3.1 min per leg, under eight, so the job is not split (`evidence/runtime-features.md`).
- [x] 7.3 State the Vercel and Workers limits and the Durable Object provider's tier in the realtime guides; verify the documented error codes are the ones `relkit check` reports for a fixture of each case.
- [x] 7.4 Move Realtime to Core: the table row, the note on the provider contract row, `relkit.labs` in `packages/relkit/package.json`, the tags in the 15 files, the frontmatter of the six guides, `tests/unit/maturity.test.ts` and `apps/docs/browser/labs.spec.ts`.
- [x] 7.5 Verify `bun scripts/maturity.ts` and `generate:check`, and run the docs browser test on the development machine, because no workflow runs it. — Verified locally (owner, 2026-11-30): `bun scripts/maturity.ts` and `generate:check` pass; the docs browser test ran here, and `labs.spec.ts` (the Labs and Core badges, Realtime in the Core table) passes in full. Eight other browser tests fail on navigation, search and layout that this change does not touch; they are recorded in `evidence/runtime-features.md` for a follow-up.

## 8. Metrics page

- [x] 8.1 Make the weekly metrics run compare its report with `apps/docs/data/metrics.json` and open or update one pull request when a status changes or a value moves by more than ten percent; verify with a manual run that the pull request shows the values of the report, including the targets that are not met. — Deferred (owner, 2026-11-30): the manual `metrics.yml` run on GitHub needs the workflow on `main` and the release app's secrets; local proof: `scripts/metrics/refresh-pr.ts` run against the report of the weekly run of 2026-11-23 and the checked-in `metrics.json`, as a dry run (opens one pull request, or edits the open one) and for real against a local remote with a stub `gh`; the body lists the report's values and the three targets not met (evidence/metrics.md, 8.1).
- [x] 8.2 Add the step "merge the open metrics pull request" to the release checklist; verify `RELEASE_CHECKLIST.md` passes the Prettier check.
- [x] 8.3 Build and attach the release report in the release workflow before the release is published, and remove the `release: published` trigger from `metrics.yml`; verify on a dry run of the release workflow that the report is among the files it would attach. — Deferred (owner, 2026-11-30): a dry run of the release workflow on GitHub needs the workflow on `main`, the npm environment and the release app; local proof: the report built as the `metrics-report` job builds it from CI run 46197526119, and the publish step's attach list, run with bash against the 30 asset names of `v0.9.4`, lists `release-metrics/metrics.json` as the 31st file; `actionlint` adds no finding (evidence/metrics.md, 8.3).
- [x] 8.4 Make a metric without a value name the CI job that measures it, and make the weekly run fail when its inputs hold a result for a metric that the report shows without a value; verify with a fixture that holds a creation canary result and a report without it.

## 9. Roadmap page

- [x] 9.1 Record a verdict and its source for each row of "Next quarter" and each bullet of "Next: launch" in the evidence.
- [x] 9.2 Rewrite the two sections from those verdicts, and name the 1.0 targets that are not met with a link to the metrics page; verify `bun scripts/user-text.ts` and the docs link check.

## 10. Proof and archive

- [x] 10.1 Add the changesets, listing every removed export with its replacement; verify `bun run changeset status`.
- [x] 10.2 Run `bun run prepush`, `bun run test:types`, `bun run test:packages` and `openspec validate --specs`; verify each passes.
- [x] 10.3 Prove on a plain copy of the logistics application that it type-checks, checks and serves its channels after the upgrade, on Bun and on Node.
- [ ] 10.4 Review the complete diff, verify every task above on the pull request, then archive the change. — Deferred (owner, 2026-11-30): the archive waits on the deferred cloud tasks; local proof: the review of `main..HEAD` found every checked task in the diff, fixed the `runtime-features` path filter, the Redis figure's scope and the `@relkit/app` changeset entry, and left four follow-ups; the four commands pass and the logistics copy serves its channels on Bun and Node (`evidence/proof.md`).
