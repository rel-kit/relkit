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

| Suite                                                                                                                                            | Runner               | Runs in                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------- |
| `packages/relkit/tests/realtime` (9 files, own `vitest.config.ts`, coverage thresholds)                                                          | Vitest               | no workflow; locally `bun run test:packages` (through `verify`) or the `relkit` package's `test` script |
| `packages/relkit/tests/providers-local/realtime.test.ts`                                                                                         | Vitest               | no workflow; `test:packages` only                                                                       |
| `packages/client/tests/realtime/session.test.ts`                                                                                                 | Vitest               | no workflow; `test:packages` only                                                                       |
| `packages/client/tests/compatibility/realtime-manager.test.ts`                                                                                   | `bun:test`           | no workflow; `test:packages` only                                                                       |
| `tests/runtime-rpc/runtime-hono/realtime-rpc.test.ts`, `realtime-abort.test.ts`, `realtime-cancel-log.test.ts`, `realtime-session-guard.test.ts` | Vitest               | no workflow; locally `bun run test:runtime-rpc`, which `bun run test` includes and `verify` does not    |
| `tests/runtime-rpc/runtime-hono/realtime-abort.bun.test.ts`, `realtime-cancel-log.bun.test.ts`, `realtime-session-guard.bun.test.ts`             | `bun:test`           | no workflow; no root script names them either                                                           |
| `packages/testing/tests/conformance/local-storage.test.ts` (local provider against the realtime conformance suite, in process)                   | Vitest               | no workflow; `test:packages` only                                                                       |
| `integrations/packages/redis/tests/runtime-conformance.test.ts` (cache, realtime and agent state, spawned on Bun and on Node)                    | `bun:test`           | `checks.yml` → `runtime-http`, Node 22 and Node 24 legs only, with `RELKIT_TEST_DOCKER=1`               |
| `integrations/packages/cloudflare/tests/realtime-durable-object.test.ts`                                                                         | `bun:test`           | `workers-runtime.yml`, nightly (`bun test integrations/packages/cloudflare/tests`); 20 runs, all passed |
| `packages/cli/tests/check-vercel-realtime.test.ts`, `packages/cli/tests/dev-reload/realtime-origin.test.ts`                                      | (CLI package suites) | no workflow; `test:packages` only                                                                       |

The `runtime-http` log of run 46197526119 (Node 24 leg) shows the Redis module really runs: "cache, realtime and agent state pass on bun" and "… on node", both passed.

### Postgres suites: runner and workflow

All seven files in `integrations/packages/postgres/tests` use `bun:test`, and the harness `postgres-harness.ts` imports `SQL` from `"bun"`.

| Suite                                                                                                       | Runner     | Runs in                                                                                               |
| ----------------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------- |
| `jobs-conformance.test.ts`, `events-conformance.test.ts`                                                    | `bun:test` | `checks.yml` → `postgres-backend` (`bun run test:postgres`), Bun 1.3.10, `postgres:16-alpine` service |
| `jobs-crash.test.ts`, `schedules.test.ts`, `worker-modes.test.ts`, `events.test.ts`, `retry-policy.test.ts` | `bun:test` | same job                                                                                              |

No Postgres suite runs on Node. The `postgres-backend` job took 58 s on run 46197526119 and is required by the CI gate.

### What surprised

- **The newcomer workflows have never executed their job.** All 153 runs of the three newcomer workflows are skipped or held. None has a schedule, so even with credentials set they would run only on pull requests and on request.
- **Most realtime suites run in no workflow.** Only the Redis conformance module (on the Node legs of `runtime-http`) and the Durable Object test (nightly) run in CI. The three `*.bun.test.ts` runtime-RPC files are named by no script: `test:runtime-rpc` is a Vitest run over `tests/runtime-rpc`, and they are written for `bun test`.
- **The local provider already passes the realtime conformance suite**, in `packages/testing/tests/conformance/local-storage.test.ts`, but in process on Vitest and in no workflow. D7's "new module, the Redis pattern" is the cross-runtime form of a test that exists.
- **The Redis module runs twice and never on the Bun leg.** It spawns both Bun and Node itself, and runs only on the two Node legs, so its Bun case runs twice per CI run.
- **The `relkit` package's realtime Vitest project has coverage thresholds** (99 % lines, 94 % branches) that no CI run enforces.

## 1.2 Duration of each `runtime-http` leg

Three recent successful runs of `checks.yml`, 2026-11-28. Durations are in seconds, from the job's and each step's `startedAt` and `completedAt` in `gh run view <id> --json jobs`.

| Run                         | Event          | Bun 1.3.10 | Node 22 | Node 24 |
| --------------------------- | -------------- | ---------- | ------- | ------- |
| 46197526119 (`main`, #218)  | `push`         | 120        | 163     | 135     |
| 46196774863 (release PR)    | `pull_request` | 108        | 139     | 115     |
| 46191925310 (dependency PR) | `pull_request` | 134        | 172     | 163     |

Every leg finished in under three minutes; the slowest was Node 22 at 2 min 52 s. The job's timeout is 30 minutes.

Where the time goes, per step (seconds; Bun / Node 22 / Node 24):

| Step                                             | 46197526119  | 46196774863  | 46191925310  |
| ------------------------------------------------ | ------------ | ------------ | ------------ |
| Set-up, checkout, toolchains                     | 14 / 6 / 17  | 6 / 5 / 9    | 6 / 8 / 6    |
| `bun install --frozen-lockfile`                  | 9 / 12 / 10  | 13 / 14 / 13 | 15 / 11 / 12 |
| Build the packages the packed candidate needs    | 62 / 90 / 63 | 57 / 74 / 54 | 72 / 94 / 88 |
| Serve one app through both runtime adapters      | 6 / 9 / 6    | 5 / 7 / 5    | 7 / 9 / 10   |
| The `api` template's HTTP suite                  | 22 / 34 / 22 | 23 / 26 / 21 | 28 / 34 / 34 |
| Record and upload the metrics result             | 2 / 1 / 2    | 1 / 1 / 2    | 1 / 1 / 1    |
| Redis, Sentry and SQLite conformance (Node legs) | – / 8 / 10   | – / 9 / 8    | – / 10 / 8   |

The build is about half of every leg (47 % to 55 %). A `runtime-features` job with the same build would start from about 1.5 to 2 minutes before its first suite, which leaves roughly 6 minutes of the 8-minute budget of D7 for the suites of both changes.

## 2.1 Exports of `@relkit/postgres`

Recorded on 2026-11-30 from the three entries on this branch before the change, with the verdicts of D6. "Used by" lists the importers outside the package's own `src` and `tests`, found with `rg` over the repository (generated docs excluded).

- **Application API**: the Postgres guide, its two examples (`apps/docs/examples/postgres`) or `relkit add jobs|events --provider postgres` use it, or it is the type of something they use.
- **Provider API**: the generated server or a conformance run against the package uses it, or it is the type of something they use. The generated server reads `runtimeIntegration` from the runtime entry (`packages/relkit/src/engine/provider-registry-validation.ts`) and calls the jobs runtime and event provider it creates; `scripts/packed-provider-conformance.ts` constructs both providers from the packed package and runs `@relkit/testing`'s suites against them, as it does with `@relkit/redis/runtime`.
- **Internal**: nothing outside the package uses it. Removed from the public entry; the source keeps it.

### `@relkit/postgres` (15 exports before, 10 after)

| Export                                       | Kind  | Used by                                                   | Verdict         |
| -------------------------------------------- | ----- | --------------------------------------------------------- | --------------- |
| `postgresJob`, `postgresEvent`               | value | guide, `examples/postgres/config.ts`, `relkit add`        | Application API |
| `PostgresJobOptions`, `PostgresEventOptions` | type  | parameters of the two constructors                        | Application API |
| `PostgresConnectionOptions`                  | type  | base of both option types                                 | Application API |
| `PostgresUrlInput`                           | type  | the `url` option                                          | Application API |
| `PostgresTableOptions`                       | type  | `schema` and `tablePrefix`, also of `outbox`              | Application API |
| `PostgresJobAdapter`, `PostgresEventAdapter` | type  | return types of the two constructors                      | Application API |
| `PostgresTables`                             | type  | `PostgresDatabase.tables`, reached from the runtime types | Provider API    |
| `postgresTables`                             | value | the package only                                          | Internal        |
| `postgresBackendSql`                         | value | the package only; the runtime creates its own tables      | Internal        |
| `postgresIntegration`                        | value | the package only                                          | Internal        |
| `postgresConnectionContract`                 | value | the package only                                          | Internal        |
| `createEventEnvelope`                        | value | the package only (outbox and event provider)              | Internal        |

### `@relkit/postgres/drizzle` (4 exports, unchanged)

| Export                                                 | Kind  | Used by                                   | Verdict         |
| ------------------------------------------------------ | ----- | ----------------------------------------- | --------------- |
| `outbox`                                               | value | guide, `examples/postgres/place-order.ts` | Application API |
| `OutboxOptions`, `OutboxTransaction`, `PostgresOutbox` | type  | parameter and return types of `outbox`    | Application API |

### `@relkit/postgres/runtime` (24 exports before, 18 after)

| Export                                                                                                                                                | Kind        | Used by                                                                  | Verdict      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------ | ------------ |
| `runtimeIntegration`                                                                                                                                  | value       | the generated server                                                     | Provider API |
| `createPostgresJobsRuntime`, `createPostgresEventProvider`                                                                                            | value       | `scripts/packed-provider-conformance.ts`, the runtime conformance of 2.4 | Provider API |
| `PostgresJobsRuntime`, `PostgresJobsRuntimeOptions`, `PostgresEventProvider`, `PostgresEventProviderOptions`                                          | type        | what the two constructors take and return                                | Provider API |
| `PostgresFaults`                                                                                                                                      | type        | the `faults` option; the jobs suite's ambiguous-write case needs it      | Provider API |
| `PostgresTaskDefinition`, `PostgresWorkerRegistration`, `PostgresWorkerHandle`, `PostgresWorkerLoopOptions`, `PostgresJobWorker`, `ClaimedOccurrence` | type        | members of `PostgresJobsRuntime` the generated server calls              | Provider API |
| `PostgresEventTrigger`                                                                                                                                | type        | `PostgresEventProvider.registerTrigger`, called by the generated server  | Provider API |
| `PostgresDatabase`, `PostgresDatabaseOptions`, `BackgroundFiber`                                                                                      | type        | the `database` member and option of both providers                       | Provider API |
| `openPostgresDatabase`                                                                                                                                | value       | the package only (`integration.ts` shares one pool per database)         | Internal     |
| `PostgresBackendError`, `PostgresRunNotFoundError`                                                                                                    | value       | the package only; a rejection still carries its `_tag`                   | Internal     |
| `occurrenceIdentity`                                                                                                                                  | value       | the package only; the guide documents the `<schedule>@<time>` format     | Internal     |
| `workerRole`, `PostgresWorkerRole`                                                                                                                    | value, type | the package only; the guide documents `RELKIT_WORKER_ROLE`               | Internal     |

Eleven exports leave the public entries; `.changeset/postgres-core.md` lists them. The spec's "what its generated server and migrations use" reads, for this package, as the generated server and the conformance runs against it: the package has no migrations, since the runtime creates its tables on first start.

### Verification

- `bun run typecheck` in `integrations/packages/postgres`: passes.
- `bun x turbo run build --filter=@relkit/postgres --filter=create-relkit` (create-relkit packages the templates): 12 of 12 tasks pass.
- `bun x turbo run build typecheck --filter='./examples/*'`: 46 of 46 tasks pass.
- `tsc --noEmit` in `apps/docs`, which type-checks the two Postgres examples against the built package: passes.
- `bun run generate` in `apps/docs` rewrites the generated Postgres reference: 10, 18 and 4 exports; the export-map audit goes from 2884 to 2873 declarations.

## 2.2 The test harness on the package's own client

`integrations/packages/postgres/tests/postgres-harness.ts` now opens its connections with `@effect/sql-pg` (the client `openPostgresDatabase` uses), starts and stops Docker with `node:child_process` and waits with `node:timers/promises`; it no longer imports from `"bun"` or calls `Bun.*`.

- Before the change, `RELKIT_TEST_POSTGRES_URL=<postgres:16-alpine service> bun run test:postgres`: 25 pass, 0 fail, 63 `expect()` calls across 7 files.
- After the change, the same command against the same server: 25 pass, 0 fail, 63 `expect()` calls across 7 files.
- The Docker path, `RELKIT_TEST_DOCKER=1 bun test integrations/packages/postgres/tests/jobs-conformance.test.ts`: 2 pass; the container is removed afterwards.

## 2.3 The `runtime-features` job

`promote-agent-adapters` had not created the job, so this change creates it in `.github/workflows/checks.yml`:

- `runtime-features-changes` (pull requests only) sets `changed` when the diff touches `integrations/packages/postgres/`, the `relkit` areas the backend and realtime build on (`contracts`, `engine`, `events`, `jobs`, `provider`, `providers-local`, `realtime`, `runtime`), the realtime and local-provider tests of `relkit`, `packages/client/src/react/`, the client's realtime and compatibility tests, `packages/testing/`, the realtime runtime-RPC tests, `bun.lock` or `checks.yml`.
- `runtime-features` is a matrix of Bun 1.3.10, Node 22 and Node 24 with the `postgres:16-alpine` service of `postgres-backend`. It runs on every push and dispatch, and on a pull request when `changed` is `true`.
- The CI gate requires it: `success`, or `skipped` only when the detection job said `changed=false`.

Verification on run 46317201301 (head `a3e67af`, pull request 219), whose `runtime-features` legs ended with a step that runs `exit 1` on purpose:

| Leg        | `runtime-features` job | Its conformance step | Its deliberate step | `runtime-http` job | Recorded HTTP result (artifact `metrics-runtime-http-*`) |
| ---------- | ---------------------- | -------------------- | ------------------- | ------------------ | -------------------------------------------------------- |
| Bun 1.3.10 | failure (141516802598) | success              | failure             | success            | `outcome: success`, bun 1.3.10                           |
| Node 22    | failure (141516802534) | success              | failure             | success            | `outcome: success`, node v22.23.5                        |
| Node 24    | failure (141516802523) | success              | failure             | success            | `outcome: success`, node v24.22.3                        |

A failing step in `runtime-features` leaves the result recorded for the HTTP metric unchanged. The deliberate step was removed in the next commit. `actionlint` passes on the workflow, and the workflow tests under `tests/unit` (10 files, 39 tests) pass.

## 2.4 Postgres runtime conformance

`integrations/packages/postgres/tests/conformance/postgres-conformance.ts` imports the built package and the harness of 2.2 and runs, on the runtime that starts it, `@relkit/testing`'s jobs suite (six cases, with the lost-response fault), its events suite (five cases, delivery driven by `deliverDue`) and the check that two instances ticking one 100 ms schedule for 1.5 s give every claimed occurrence exactly one run. CI runs it with `bun` on the Bun leg and with `node --experimental-strip-types` on the Node legs. It is not a `*.test.ts` file, so `bun run test:postgres` does not pick it up; the fault-injection suites stay there, on Bun (D2).

Seen to fail with the behaviour broken, locally against `postgres:16-alpine`, each break reverted afterwards:

- Schedules: with the row lock (`for update skip locked`), the occurrence key check and the occurrence's dedupe key all removed, the module fails with "an occurrence has more than one run" (three runs per occurrence). Removing only one or two of the three guards does not make it fail: each guard alone keeps one run per occurrence.
- Jobs: with `cancel` sent to a run that does not exist, `cancel-race=fail`.
- Events: with `publish` persisting nothing, `delivery`, `retry-after-failure` and `backend-failure` fail.

In CI, run 46317201301, the step passed on all three legs with every case passing:

| Leg        | Job          | Last line                                     | Leg time |
| ---------- | ------------ | --------------------------------------------- | -------- |
| Bun 1.3.10 | 141516802598 | `Postgres conformance passed on bun 1.3.10`   | 52 s     |
| Node 22    | 141516802534 | `Postgres conformance passed on node 22.23.5` | 54 s     |
| Node 24    | 141516802523 | `Postgres conformance passed on node 24.22.3` | 52 s     |

Locally it also passes on Bun 1.3.10 and Node 24.22.2.

**Finding for `@relkit/testing` (not changed here):** two breaks that should fail a published suite did not. With the `loseSubmitResponse` fault ignored, the jobs case `unknown-acknowledgement` still passes; with `deliverDue` delivering to no consumer, the events case `delivery` still passes. Both suites may accept a provider that does not do what the case names. Recorded for the lead.

## 2.5 The Postgres backend in Core

- `scripts/maturity-features.ts`: the row "Postgres durable backend" is `core`, next to the jobs row that already names the backend.
- `integrations/packages/postgres/package.json`: `relkit.maturity` is `core`.
- The `@experimental` tag is gone from the 17 source files that carried it; `rg @experimental integrations/packages/postgres/src` finds nothing.
- `apps/docs/content/docs/modules/jobs/providers/postgres.mdx`: `labs: true` removed from the frontmatter. The generated API page, the maturity table, `labs-routes.json` and the roadmap status were regenerated.
- `packages/create-relkit/package.json`: `bun run release:sync` records the backend's catalog entry as `core`; CI's contributor quickstart failed with "Release metadata is stale" until it did (run 46318930475).
- `tests/unit/maturity.test.ts`: the backend leaves the list of Labs features, and a new test asserts the row and the manifest are `core`. Run before the move, the new test failed; after it, the file passes (7 tests).

Verification: `bun scripts/maturity.ts` passes (53 packages, 38 features); `bun run generate:check` in `apps/docs` reports the generated documentation current; the package's `typecheck`, `bun run scripts/file-size.ts` and `bun run test:postgres` (25 pass) pass.

## Section 3: Railway deploy

The Railway tasks (3.1, 3.5 and the plan for 3.4) are recorded in [`railway.md`](railway.md).

The Vercel and Cloudflare tasks (4.1 to 4.5) are recorded in [`vercel-cloudflare.md`](vercel-cloudflare.md): both tests passed three runs or more in a row with the signed-in CLIs, Vercel deploy moved to Core by the owner's decision, and Cloudflare deploy stays Labs. The Railway runs (3.3, 3.4) and its move to Core are in [`railway.md`](railway.md), and the secrets the owner sets for the nightly runs in [`secrets-to-set.md`](secrets-to-set.md).

The Realtime tasks of section 5 are recorded in [`realtime.md`](realtime.md).

The roadmap tasks of section 9 are recorded in [`roadmap.md`](roadmap.md).
