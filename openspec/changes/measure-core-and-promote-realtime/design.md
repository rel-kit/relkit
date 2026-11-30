# Design

## Context

The rule for moving a feature to Core is on the maturity page: tests on every supported runtime, a docs guide, and for a deploy target a newcomer deploy test that passes in CI. The move is one pull request that changes the maturity table, the package's `relkit.maturity` field, its `@experimental` tags and its docs badges. `scripts/maturity.ts` fails when those disagree.

What was read before this design was written:

- **Railway.** `railway-newcomer.yml` runs on `pull_request` and `workflow_dispatch`, and only when `vars.RELKIT_TEST_RAILWAY == '1'` and the pull request is not from a fork. It has no schedule. It needs `secrets.RAILWAY_API_TOKEN` and `vars.RAILWAY_WORKSPACE`. Without a token the walkthrough script runs a stub test and records `stubbed`, which the metrics report shows as "no data". The live test creates the `api` template, adds jobs and events on Postgres, deploys, and then proves three things: one instance works, a job submitted before a redeploy completes after it, and with two instances every schedule occurrence has exactly one run. It deletes its project in a `finally` block.
- **Postgres.** `@relkit/postgres` exports `.`, `./runtime` and `./drizzle`; 17 of its 33 source files carry the tag. No Postgres jobs backend exists in `relkit` or `@relkit/local`. CI runs its suites in the `postgres-backend` job on Bun, against a `postgres:16-alpine` service. The harness imports `SQL` from `"bun"`.
- **Realtime.** `relkit/realtime` re-exports nine modules, among them dispatcher services, provider dispatch helpers, telemetry services and error classes. 15 of 21 source files carry the tag. Providers: `localRealtime()` in `@relkit/local` and `redisRealtime()` in `@relkit/redis`, both in Core packages, and `durableObjectRealtime()` in `@relkit/cloudflare`, which is Labs. `relkit check` refuses a channel on Vercel without a shared provider (`RELKIT_VERCEL_REALTIME_PROVIDER_REQUIRED`) and any realtime provider other than the Durable Object one on Workers (`RELKIT_WORKERS_PROVIDER_UNSUPPORTED`).
- **The Redis provider's storage.** `redisRealtime()` keeps everything a profile retains, the events of every channel, the presence leases and the idempotency records, as one JSON value under the key `relkit:realtime:<profile>`. An append reads the value, changes it and writes it back with a compare-and-set script; on a conflict it retries for five seconds and then fails (`state-store.ts`). A Redis stream carries only the notification that the value changed. The providers guide says the events are in Redis Streams that every gateway reads. Agent state on Redis uses the same store.
- **The conformance suite.** `@relkit/testing`'s realtime suite has six cases, each run with two instances on one backend: wake on append, read after a checkpoint, concurrent appends, an idempotent append, a wait deadline and a backend failure. It has no case for access, renewal, gaps, presence or limits.
- **Known gaps between the guides and the code.** No realtime code answers 429 or 503: the guide's overload responses have no status mapping. The two declaration errors, "A channel without events must declare presence" and "Member presence requires a protected channel", do not name the channel.
- **CI.** The runtime matrix is the `runtime-http` job of `checks.yml`: Bun 1.3.10, Node 22 and Node 24. It runs the runtime adapter tests and the `api` template's HTTP suite, records the HTTP result for the metrics report, and then, on the Node legs, runs the Redis, Sentry and SQLite conformance suites. `test:packages`, `test:runtime-rpc` and `test:restart` run in no workflow; they run locally through `bun run verify`. One Vitest file already runs on Bun, with `bun x --bun vitest`. No workflow runs the docs browser tests.
- **Metrics.** The docs page renders `apps/docs/data/metrics.json` unless `RELKIT_METRICS_REPORT` is set, and no workflow sets it or commits the file. Two of the inputs of 2026-11-06 are stored in `apps/docs/data/metric-inputs`. `metrics.yml` runs weekly, on request and when a release is published, and uploads its report as an artifact. The report of 2026-11-23:

  | Metric                          | Value                        | Status  |
  | ------------------------------- | ---------------------------- | ------- |
  | Creation success                | 5 of 5 templates             | met     |
  | Time to a first route           | 13 s                         | met     |
  | Time to a Railway deploy        | no data                      | no data |
  | Runtimes passing the HTTP suite | Bun 1.3.10, Node 22, Node 24 | met     |
  | Reload p95                      | 2415 ms (target 1000 ms)     | not met |
  | `relkit check` memory           | 2.49× `tsc` (target 1×)      | not met |
  | Agent eval pass rate            | 33.3% (1 of 3 runs)          | met     |
  | Outside contributions           | 1 in 30 days                 | not met |
  | Published packages              | 6 first-party plus 18        | met     |

## Goals and non-goals

**Goals**

- Every claim the 1.0 criteria make about Railway, the Postgres backend and the metrics is backed by a CI run, and the metrics page shows the result, including the targets that are not met.
- Realtime has a specification, runs in CI on every Tier 1 runtime, has a public surface that was chosen, and has a measured load on its shared provider.
- The maturity table, the specifications and the docs agree.

**Non-goals**

- Meeting the reload and `relkit check` memory targets. This change publishes that they are not met; the work to meet them is its own change, and 1.0 waits for it.
- Moving Cloudflare deploy, the Workers runtime, the Cloudflare bindings or AWS hosting to Core. The Cloudflare test is scheduled by this change (D14); the move is a later change.
- Moving the Inngest, Trigger.dev or Effect MQ adapters, or the Sentry and OTLP exporters, to Core.
- Moving the Durable Object realtime provider to Core.
- New realtime behaviour beyond what a finding of D5 decides.
- Agent adapters and graph workflows (`promote-agent-adapters`).
- Escape hatches and eject.

## Decisions

### D1: The Postgres backend moves first

The Railway guide and its test use `@relkit/postgres`, so a Core Railway target on a Labs backend would promise more than the backend does. The order inside the pull request is Postgres, Railway, Realtime, then the pages that report the result.

### D2: Postgres conformance runs on Node through the pattern the Redis provider uses

`integrations/packages/redis/tests/runtime-conformance.test.ts` runs the published suites on Bun and on each Node. The Postgres backend gets the same kind of module: the shared jobs and events conformance suites and the one-run-per-occurrence test, run on the runtime of the matrix leg. The harness stops importing Bun's `SQL` and uses the client the package itself uses, so one harness serves every runtime. The job of D7 gets the Postgres service container that `postgres-backend` has.

The fault-injection suites stay on Bun in the `postgres-backend` job. They test the backend's SQL and leases, which do not differ by runtime; the conformance suites are what cross the runtime boundary.

- **Alternative:** port all seven test files to Vitest. Rejected: it rewrites tests that pass in order to change where they run.

### D3: The Railway test runs nightly, on request and on pull requests that touch what it tests

- `schedule` once a night on `main`, on both images the guide offers (`--runtime bun` and `--runtime node`).
- `workflow_dispatch` stays.
- `pull_request` stays, limited by path to the Railway target, the container build, `@relkit/postgres`, the `api` template and the test's own scripts. Today every pull request starts the workflow and skips it.
- A nightly failure opens or updates one issue that names the image and the first `RELKIT_*` error line, as the creation canary does. A pull request run never opens an issue.
- The test runs in a Railway workspace that is used for nothing else and has a spend limit. Before a run creates a project, it deletes projects in that workspace that are named `relkit-test-*` and older than one day. The `finally` block cannot run when the runner is cancelled, and a leftover project with Postgres and two instances costs money. The sweep deletes by name, so it must never run in a workspace that holds anything else; the job fails before the sweep when the workspace contains a project without the prefix.

The job stays opt-in through `RELKIT_TEST_RAILWAY`, so a fork or a clone without credentials skips it instead of failing.

### D4: Railway moves to Core after three passing runs

The specification says a target is Labs until its newcomer deploy test passes in CI. One pass does not tell a working target from a lucky run, and a nightly pass on `main` can only be seen after the merge. The evidence is therefore three passing runs, each on both images, recorded with their run IDs, dates and times in the evidence. The owner changed the bar from three different days to three runs on 2026-11-30 (decision 7 below). The nightly schedule then keeps the claim true.

### D5: The realtime specification is written from the guides, and the code decides what stays in it

The six guides under `modules/realtime` are the most complete statement of the behaviour, and the `realtime` delta is taken from them. It is a draft until every requirement is tied, in `evidence/report.md`, to the test that proves it. Three outcomes are possible for a requirement:

- A test exists: it is listed.
- No test exists and the code does what the guide says: the test is written, in the conformance suite when the behaviour belongs to a provider.
- The code does not do what the guide says: it is a finding. The lead decides whether the code changes or the guide and the requirement do, and the delta is revised to the decision before the tags are removed.

Three findings are known before the work starts:

| Finding | The guides say                                                    | The code does                                              |
| ------- | ----------------------------------------------------------------- | ---------------------------------------------------------- |
| F1      | A limit is answered with a typed 429 or 503                       | No realtime error is mapped to either status               |
| F2      | Redis keeps events in streams that every gateway reads            | One value per profile; a stream carries only notifications |
| F3      | (the delta's first draft) a refused declaration names the channel | The two errors do not name it                              |

F3 is already corrected in the delta. F1 is decided: the code changes, and a realtime limit is answered with 429 for a principal's limit and 503 for capacity, as the agent endpoints already answer theirs. F2 is decided with the measurement of D9.

### D6: The public surface of realtime is reviewed before the tags are removed

Once an export is Core, removing it needs a deprecation window. `relkit/realtime` exports things an application never calls, such as `setActiveRealtimeDispatcher`, `RealtimeDispatcherLive`, `providerSourceLayer` and `limitsForEffect`. Before the tags come off, `evidence/report.md` lists every export of `relkit/realtime`, `relkit/realtime/operation-id` and the realtime types of `@relkit/client/react`, each with one verdict:

- **Application API**: a guide or the API reference describes it. It stays.
- **Provider API**: a provider package needs it. It stays, and it belongs to the Core row "Provider and adapter contract".
- **Internal**: only RelKit's own packages import it. It leaves the public entry.

The same review is done for `@relkit/postgres`, whose `./runtime` entry exports worker and occurrence internals.

The note on the Core row "Provider and adapter contract" changes from "Realtime and agent adapter contracts follow their Labs features" to name agent adapters only.

### D7: The new suites run in their own matrix job

| Suite                                                                         | Runner today                   | Where it runs after this change                        |
| ----------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------ |
| `packages/relkit/tests/realtime`                                              | Vitest                         | Node 22, Node 24, and Bun through `bun x --bun vitest` |
| `packages/relkit/tests/providers-local/realtime.test.ts`                      | to be recorded in the baseline | the legs its runner supports                           |
| `packages/client/tests/realtime` and `compatibility/realtime-manager.test.ts` | to be recorded in the baseline | the legs its runner supports                           |
| `tests/runtime-rpc/runtime-hono/realtime-*.test.ts`                           | Vitest                         | Node 22, Node 24, and Bun through `bun x --bun vitest` |
| `tests/runtime-rpc/runtime-hono/realtime-*.bun.test.ts`                       | `bun:test`                     | Bun leg                                                |
| Local provider against `@relkit/testing`'s realtime conformance               | new module, the Redis pattern  | all three legs                                         |
| Postgres runtime conformance (D2)                                             | new module                     | all three legs                                         |

The suites do not go into `runtime-http`. That job records the result of the HTTP suite for the metrics report, and a failing realtime test must not turn the HTTP metric red. They run in a matrix job of their own, `runtime-features`, with the same three legs, required by the CI gate and limited by path to the realtime and Postgres code and their tests. `promote-agent-adapters` adds its agent suites to the same job; whichever change lands first creates it. With the suites of both changes, a leg stays under eight minutes; the measured time is recorded, and a leg that exceeds it is split by feature.

### D8: Core covers the local and Redis providers on Bun and Node

- The Durable Object provider stays Labs because its package and the Workers runtime are Labs. The providers guide gains a row for it, with the badge.
- The two `relkit check` errors for Vercel and Workers stay as they are. The realtime guide states both limits, so the Core promise does not read as "works on every target".

### D9: The Redis provider is measured on two instances before the freeze

The Redis provider is the one a production application uses, so Core on realtime is a promise about it. With one value per profile, the cost of an append grows with everything the profile retains, and every channel contends for one key. Before the tags are removed:

- A load test with two instances on one Redis measures the time and the failure rate of an append at several levels of active partitions, retained events and appends per second. Nothing is promised before the numbers exist: the lead sets the figure Core promises, and decides whether the layout changes, from the results.
- If the layout cannot meet it, the layout changes before the freeze: retained events per partition in a Redis stream, which is what the guide already describes, with presence and idempotency records under their own keys. A stored layout that changes after Core needs a migration; before Core it needs a note in the changelog and an epoch change, which subscribers already handle as a gap.
- If the layout meets it, the guide is corrected to describe one value per profile, and states the measured figure as the provider's limit.
- The harness is shared with `promote-agent-adapters`, which measures agent state on the same store. The two results are decided together.

### D10: The metrics page is refreshed by a pull request when a result changes

The weekly `metrics.yml` run already builds the report from CI's artifacts. After it does, it compares the report with `apps/docs/data/metrics.json` and opens or updates one pull request, through the app that opens the release pull request, only when a metric's status changes or a measured value moves by more than ten percent. The maintainer who prepares a release merges the open metrics pull request before versioning, so every release publishes current numbers. The page stays a file in the repository: the docs build needs no network and a reader can see when a number changed.

- **Alternative:** set `RELKIT_METRICS_REPORT` when the docs are deployed. Rejected: the deployed page would differ from the repository, and `generate:check` could not cover it.
- **Alternative:** a pull request every week. Rejected: measured values change a little on every run, so someone would merge a pull request weekly for no information.
- A metric shows "no data" only when no CI job measured it. After this change the report has a value for the Railway time as well, because the nightly test writes it.

### D11: The release report is built before the release is published

`metrics.yml` fails on a release with `HTTP 422: Cannot upload assets to an immutable release`, and the releases after `v0.9.0` started no metrics run at all. The release workflow builds the report and attaches it when it creates the release. `metrics.yml` keeps its weekly and manual runs and no longer runs on `release: published`.

### D12: The tier requirement stops listing Labs features

The scenario "Maturity table is published" in `release-stability` names realtime, agent adapters and graph workflows as Labs. This change and `promote-agent-adapters` both make that false. Both replace the scenario with one that points at the maturity table, and both add the bar for moving to Core to the requirement. The two deltas give the same text, so the changes can be archived in either order.

### D13: The roadmap page is checked row by row

Each row of the "Next quarter" table and each bullet under "Next: launch" gets a verdict with its source in `evidence/report.md` before the page is rewritten. One row is not what it seems: the typed client sends route calls over REST (`rest-link.ts`), while the changelog still describes fixes to the `/_relkit/v1/rpc` endpoint. The page says what a reader can rely on, not what the plan intended. It also says which 1.0 targets are not met, with a link to the metrics page.

### D14: The Vercel and Cloudflare tests get the same schedule

Both workflows have the shape of the Railway one and have never run: each is gated on a repository variable that is not set. This change gives both the treatment of D3: a nightly schedule, a path filter for pull requests, an issue on a nightly failure, and an account used for nothing else. Each script already deletes what it creates in a `finally` block; each gets the sweep for what a cancelled run leaves behind.

- **Vercel deploy moves to Core** on the bar of D4: three passing runs. (Not reached in this change; see decision 8.) It has no package of its own, runs the Node server, which is Tier 1, and uses an external durable backend, which is the Postgres backend this change moves first.
- **Cloudflare deploy stays Labs in this change.** Its test is scheduled and its runs are recorded, but the target deploys the Workers runtime and `@relkit/cloudflare`, both Labs, and neither is a Tier 1 runtime or a reviewed surface. A Core target on a Labs runtime would promise more than the runtime does, which is the reason of D1. Moving the three together is a later change, and the recorded runs are its evidence.
- The rule becomes part of the specification: a deploy target is not Core while the runtime or a package it deploys is Labs.

## Risks

- **A nightly deploy can fail for reasons outside RelKit** (Railway incidents, registry timeouts). The issue it opens names the failing step, and the test's own timeouts stay as they are. Three failures in a row with a RelKit error line are a regression; the evidence format makes the two cases distinguishable.
- **Three cloud accounts are billed.** A Railway run creates a project with Postgres and two instances for a few minutes; the Vercel and Cloudflare runs create a project or a Worker with a database. Dedicated accounts, spend limits and the sweeps bound it.
- **The Redis layout has to change.** D9 makes that a decision before the freeze. It is the largest possible addition to this change; if it is needed, realtime can be split into a follow-up so that Postgres, Railway and the pages are not held.
- **The review in D6 removes exports someone uses.** Realtime is Labs, so this is allowed, but each removal is listed in the changeset with the public export that replaces it, if one does.
- **CI gets slower.** D7 sets the limit for both changes together.
- **The refreshed metrics page shows targets that are not met.** That is the purpose; the roadmap says what follows from it.

## Decisions by the owner (2026-11-29)

1. **Railway credentials.** The owner creates the account token and a workspace used for nothing else, with a spend limit, and sets the repository variable and secret. The test deploys nightly on both images.
2. **Vercel and Cloudflare.** Their tests are scheduled in this change (D14). The owner also creates the Vercel and Cloudflare credentials and the two test databases.
3. **Redis.** Measure on two instances first, for realtime here and for agent state in `promote-agent-adapters`; the figure and the layout are decided from the results (D9).
4. **Finding F1.** The code changes: realtime limits are answered with 429 and 503.
5. **Finding F2 (Redis layout).** Decided by the lead under the owner's delegation, 2026-11-30, to revisit: not accepted; the layout changes through task 6.2 before the freeze. Measurement 1 of `evidence/redis-load.md` (two instances on one local Redis, 20 s per level): with one value per profile the highest level within the rule (p95 within 50 ms, since D9 names no latency, and under 0.1 % failures) is 200 appends per second over 10 partitions and 100 retained events, without idempotency keys (p95 31.3 ms, no failures). Halved, that is 100 appends per second, 10 partitions, 100 retained events and no keys, which does not meet D9: 1 000 retained events give p95 100 ms with 1 % failures, 100 partitions fail 55 % of appends at 50 per second, and keyed appends fail half the time within 20 s because Redis never prunes receipts from the value.
6. **The load Core promises for realtime on Redis.** Decided by the lead under the owner's delegation, 2026-11-30, to revisit: 400 appends per second over two instances on one Redis 7, across 500 active partitions holding 50 000 retained events and 50 000 idempotency receipts, with p95 within 50 ms and under 0.1 % failures. It is half the highest level of measurement 2 (`evidence/redis-load.md`, after the stream layout of 6.2): 800 keyed appends per second across 1 000 partitions, 100 000 retained events and 100 000 receipts, p95 3.6 ms on Bun and 4 ms on Node, no failures. With it, F2 is closed: the code now has the layout the guide described.

7. **Three runs, not three days (2026-11-30).** The owner's words: "change to three runs, … all cli already setup feel free to use, … feel free to use computer use and chrome for auth required tasks". Tasks 3.3 and 4.3 need three passing runs instead of runs on three different days, and the runs may use the owner's signed-in Railway, Vercel and Cloudflare CLIs on the development machine instead of waiting for the repository's CI credentials. The nightly schedule keeps the claim true once the owner sets the secrets (`evidence/secrets-to-set.md`). Tokens go into the repository's secrets only by the owner's own hand.

8. **Vercel deploy stays Labs (2026-11-30).** Three deployments of the newcomer test, between 16:44 and 17:30 UTC, answered every `/healthz` for three minutes with the generated entry's 503 "The server failed to start", which it returns when activating the built server throws. The owner's rule is "i don't accept unknow issues, investigate and fix", so the session searched for the cause in 32 more deployments: 20 reproductions with a fresh project each, one with a database that never answers, one bare function reporting Vercel's process, and ten full runs on the fixed code. None failed again (40 consecutive deployments have started since 17:30), so no failing deployment could be kept and read, and the hypotheses that could be tested (slow or unreachable database, read-only filesystem, a poisoned retry, a dependency changed during the window, a Vercel incident, the background drain) do not produce that answer. Two real defects found on the way are fixed with tests that failed first: the entry's background drain could become an unhandled rejection, and a cold source evaluation on a loaded machine timed out. The cause of the three failures is not known, so Vercel stays Labs until a failure is read and fixed; the nightly run is set up to catch it: the test prints the last `/healthz` answer and the first `RELKIT_*` line of the function's runtime logs, and the entry logs the activation error (`evidence/vercel-cloudflare.md`). Railway, which passed all six runs, moves to Core.

## Open questions

1. **The load Core promises for realtime on Redis, and finding F2.** Decided; see decisions 5 and 6.
2. **Cloudflare.** D14 keeps Cloudflare deploy Labs because the Workers runtime and `@relkit/cloudflare` are Labs. If the owner wants the three moved in this change, it needs the export review of D6 for `@relkit/cloudflare` and a decision that a runtime outside Tier 1 can be Core.
