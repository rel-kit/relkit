# Measure Core for 1.0 and move the Postgres backend, Railway and Realtime to Core

## Why

RelKit adds no feature area before 1.0, and the 1.0 criteria on the versioning page are about proof: Core tested on Bun, Node 22 and Node 24, the Railway newcomer test passing, and the metrics targets met. Today the project cannot say where it stands on them. This change makes the answer visible and moves three features to Core. It does not make RelKit ready for 1.0: two targets are not met, and meeting them is other work.

- **The Railway newcomer test has never run in CI.** Its workflow has 51 runs as of 2026-11-29: 50 skipped and one held for approval because it came from a fork. The job runs only when the repository variable `RELKIT_TEST_RAILWAY` is `1`, and the repository has neither that variable nor the `RAILWAY_API_TOKEN` secret. The 1 min 40 s on the metrics page is a local run of 2026-11-06. Railway deploy is Labs for that reason, although the specification lists it as Core.
- **The Core table names a backend that is Labs.** The row "Jobs and schedules with local and Postgres backends" is Core. The only Postgres backend is `@relkit/postgres`, which is Labs, and the Railway guide and its test depend on it. Its suites run on Bun only: they use `bun:test` and Bun's `SQL` client.
- **Realtime is Labs and has no specification.** No capability under `openspec/specs` describes channels, access, replay or presence; six guides and the tests do. In CI, realtime runs only as the Redis provider's conformance suite and the nightly Durable Object test. The suites under `packages/relkit/tests/realtime`, `packages/client/tests` and `tests/runtime-rpc` run in no workflow. `useChannel` and `useRealtime` are already exported, without a tag, from `@relkit/client/react`, which is Core.
- **Realtime's shared provider has never been measured.** `redisRealtime()` keeps everything a profile retains as one value under one key and rewrites it on every append. The providers guide describes Redis Streams. No figure says what load that holds.
- **The metrics page does not show what CI measures, and CI measures two targets as not met.** The page says "no data" for six of nine metrics. The weekly report of 2026-11-23 has one metric without data, and shows reload p95 at 2415 ms against a target of 1000 ms and `relkit check` memory at 2.49 times `tsc` against a target of 1. The page renders a file committed by hand on 2026-11-06, and no workflow replaces it. The metrics run for the `v0.9.0` release failed because it uploads the report to a release that is already immutable.

The roadmap page also lists as "Planned" several items that shipped in `0.9.0`.

## What Changes

- **The Postgres backend moves to Core.** Its jobs, events and schedule conformance suites run on Bun, Node 22 and Node 24. Its public exports are reviewed before the tags are removed.
- **The Railway newcomer test runs in CI, and Railway deploy moves to Core.** The workflow runs nightly, on request, and on pull requests that change what it tests. A nightly failure opens or updates an issue. The move to Core happens after three passing runs on this change's pull request, each on the Bun image and the Node image.
- **The Vercel and Cloudflare newcomer tests run in CI too.** They get the same schedule, issue and cleanup. Vercel deploy moves to Core on the same evidence as Railway. Cloudflare deploy stays Labs, because the Workers runtime and `@relkit/cloudflare` it deploys are Labs; its recorded runs are the evidence for a later move.
- **Realtime limits are answered as the guide says.** A principal's limit is answered with 429 and capacity with 503; no realtime code sends either today.
- **Realtime moves to Core.** A new `realtime` specification is drafted from the guides and revised to what the code does: each requirement is tied to a test, and a difference between a guide and the code is decided by the lead. The realtime suites run in CI on the three Tier 1 runtimes. The Redis provider is measured on two instances; if it does not hold the load the lead sets, its stored layout changes before the freeze. The exports of `relkit/realtime` are reviewed, and what an application or a provider author does not use leaves the public entry before the freeze. Core covers the local and Redis providers; the Durable Object provider stays Labs with `@relkit/cloudflare`.
- **The metrics page shows the latest CI report, including the targets that are not met.** The weekly metrics workflow proposes the refreshed data file in a pull request when a result changes. The release report is built before the release is published.
- **The roadmap page states where the project is.** Every row is checked against the code and the changelog, and the page names the 1.0 targets that are not met.

No public API of a Core package changes. Exports of `relkit/realtime` and `@relkit/postgres` that the review marks internal are removed; both are Labs today, so the changeset lists each one and no migration is required. No new feature area is added.

Agent adapters and graph workflows move in their own change, `promote-agent-adapters`.

## Capabilities

### New Capabilities

- `realtime`: channels, browser access and its renewal, publication, replay and gaps, presence, limits, providers, and what deploy targets report.

### Modified Capabilities

- `release-stability`: the bar for moving a feature to Core is part of the tier requirement, and the published table is the source of each feature's tier.
- `deployment-targets`: Railway and Vercel are Core, a Core target's newcomer test runs on a schedule, and a target is not Core while what it deploys is Labs.
- `durable-postgres-backend`: Core, with conformance on every Tier 1 runtime.
- `project-governance`: the metrics page shows the latest CI report.
- `developer-documentation`: the example of a Labs badge is no longer the realtime guide.

## Impact

- Packages: `relkit` (the `realtime` area, its tags and the `relkit.labs` list), `@relkit/postgres` (tags, maturity field, test harness), `@relkit/redis` (the realtime store, if the measurement requires a new layout), `@relkit/testing` (realtime conformance where a requirement has no test).
- CI: a new `runtime-features` matrix job in `checks.yml`, `railway-newcomer.yml`, `vercel-newcomer.yml`, `cloudflare-newcomer.yml`, `metrics.yml` and the release workflow.
- Documentation: the realtime, Railway and Postgres guides, the maturity, roadmap and metrics pages, and the generated tables.
- Tests that state today's tiers: `tests/unit/maturity.test.ts` and `apps/docs/browser/labs.spec.ts`.
- Owner actions: for Railway, Vercel and Cloudflare each, a token, an account or workspace used for nothing else with a spend limit, the repository variable and secrets, and for Vercel and Cloudflare a test database. The owner accepted the cost of nightly test deploys on 2026-11-29.
