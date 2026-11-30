# Realtime suites in `runtime-features` (section 7)

## 7.1 The suites of D7 in the job

The owner's instruction for this phase (2026-11-30) is that "verify in CI" means verify on this machine, on Bun, Node 22 and Node 24. The CI run is deferred; the job is in `checks.yml` and runs on the next push of the pull request.

### What the job runs

Every leg builds `@relkit/postgres...` and `@relkit/testing...` (which build `relkit` and what it needs) and then runs one step per suite. Each step calls `scripts/runtime-features.sh <suite>` with `RUNTIME` set to the leg's `kind`, so a local run and a CI run use the same commands.

| Step (`<suite>`)             | Files                                                                                                                      | Bun leg                                                                   | Node legs                         |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------- |
| `relkit-realtime`            | `packages/relkit/tests/realtime` (own config), `providers-local/realtime.test.ts`, `runtime-hono/websocket-origin.test.ts` | `bun x --bun vitest`                                                      | Vitest on Node                    |
| `client-realtime`            | `packages/client/tests/realtime`; `compatibility/realtime-manager.test.ts`                                                 | `bun x --bun vitest`; `bun test` for the compatibility file               | Vitest (compatibility: no)        |
| `runtime-rpc-realtime`       | `tests/runtime-rpc/runtime-hono/realtime-*.test.ts`; `realtime-*.bun.test.ts`                                              | `bun x --bun vitest` without the three Node twins; `bun test` for `*.bun` | Vitest, every `.test.ts` file     |
| `local-realtime-conformance` | `packages/testing/tests/conformance/local-realtime-conformance.mjs` (new)                                                  | `bun`                                                                     | `node`                            |
| `postgres-conformance`       | `integrations/packages/postgres/tests/conformance/postgres-conformance.ts` (phase 2)                                       | `bun`                                                                     | `node --experimental-strip-types` |

Vitest always runs with `--maxWorkers=1 --no-file-parallelism` and excludes `**/*.bun.test.ts`, which import `bun:test`.

**Deviation from D7's table.** Three runtime-RPC files, `realtime-abort.test.ts`, `realtime-cancel-log.test.ts` and `realtime-session-guard.test.ts`, test the Node adapter: they start the server with `nodeRuntime`, and `realtime-abort.test.ts` calls `node:v8`'s `setFlagsFromString`, which Bun does not implement. Each has a `.bun.test.ts` twin that runs the same case (`*.case.ts`) on the Bun adapter. Under `bun x --bun vitest` the first fails at import and the third answers status 0 instead of 403, because the Node adapter's upgrade path does not run on Bun. The Bun leg therefore runs the twins through `bun test`; the Node legs run the three files. The five other runtime-RPC realtime files (`access`, `limits`, `presence`, `replay`, `rpc`) run on all three legs.

**The local provider's conformance module** follows the Redis pattern (`integrations/packages/redis/tests/conformance/redis-conformance.mjs`): plain JavaScript importing the built `relkit/providers-local` and `@relkit/testing`, so each runtime loads the provider as an application does. It runs the published realtime suite (15 cases) with `create(profile)` on one directory per profile, fails on any failed case, and accepts exactly one skip, `backend-failure`, because a directory has no backend to break. `packages/testing/tests/conformance/local-storage.test.ts` keeps the in-process Vitest run of the same suite.

The path filter of `runtime-features-changes` also matches `packages/relkit/tests/runtime-hono/websocket-origin` and `scripts/runtime-features.sh`.

### Local results, 2026-11-30

Machine: the development Mac (10 cores, 16 GB), Bun 1.3.10, Node 22.23.2 and Node 24.22.2 from nvm, Postgres `postgres:16-alpine` in local Docker on port 55432 (`RELKIT_TEST_POSTGRES_URL`). Each leg ran the five steps in order with `PATH` set to that Node.

| Step                         | Bun 1.3.10                            | Node 22.23.2 | Node 24.22.2 |
| ---------------------------- | ------------------------------------- | ------------ | ------------ |
| `relkit-realtime`            | 10 + 2 files, 40 + 8 tests            | 40 + 8 tests | 40 + 8 tests |
| `client-realtime`            | 4 tests; `bun test` 1 pass            | 4 tests      | 4 tests      |
| `runtime-rpc-realtime`       | 5 files, 22 tests; `bun test` 10 pass | 32 tests     | 32 tests     |
| `local-realtime-conformance` | 14 pass, `backend-failure` skip       | same         | same         |
| `postgres-conformance`       | jobs 6 pass, events 5 pass            | same         | same         |

Every step exited 0 on every runtime. Each conformance module ends with its own line, "Local realtime conformance passed on node 22.23.2" and so on, which names the runtime that ran it.

`actionlint .github/workflows/checks.yml` reports nothing; `shellcheck scripts/runtime-features.sh` reports nothing.

## 7.2 Time of each leg

### Method

The owner deferred the CI measurement (2026-11-30). The time of a leg is estimated instead from two sources:

- **Suites:** each step of 7.1 timed on this machine, wall clock around `scripts/runtime-features.sh <suite>`, one leg after the other, load average below 4 before each leg.
- **Before the first suite:** set-up, `bun install` and the build, taken from the `runtime-http` legs of 1.2 (`evidence/report.md`): 17 to 29 s of set-up and install, and 54 to 94 s of build, which is about 1.5 to 2 minutes. That build covers every package; `runtime-features` builds only `@relkit/postgres...` and `@relkit/testing...`, so the figure is an upper bound. A local `turbo run build --force` of the job's filter took 2 s because `tsc -b` reuses its build info, so it says nothing about a clean runner and is not used.

A GitHub runner is slower than this machine. The estimate doubles the local suite time and adds 2 minutes, the top of the 1.2 range.

### Local suite times, 2026-11-30 (seconds)

| Step                         | Bun 1.3.10 | Node 22.23.2 | Node 24.22.2 |
| ---------------------------- | ---------- | ------------ | ------------ |
| `relkit-realtime`            | 6.9        | 7.2          | 6.9          |
| `client-realtime`            | 0.6        | 0.5          | 0.5          |
| `runtime-rpc-realtime`       | 18.5       | 19.7         | 19.3         |
| `local-realtime-conformance` | 2.3        | 2.6          | 2.5          |
| `postgres-conformance`       | 2.2        | 2.2          | 2.2          |
| **Suites**                   | **30.5**   | **32.2**     | **31.4**     |

### Estimate per leg

| Leg     | 2 × suites | + set-up, install, build | Estimate      |
| ------- | ---------- | ------------------------ | ------------- |
| Bun     | 61 s       | 120 s                    | about 3.0 min |
| Node 22 | 64 s       | 120 s                    | about 3.1 min |
| Node 24 | 63 s       | 120 s                    | about 3.1 min |

Every leg stays under the eight minutes of D7, with about 4.9 minutes left for the agent suites `promote-agent-adapters` adds to the job. The job is not split. The runtime-RPC step is the largest suite on every runtime (61 % of the suite time); it is the one to split out first if a later leg nears the budget.

The measured CI time of each leg is deferred: it is read from the first `checks.yml` run of the pull request that includes this commit, with `gh run view <id> --json jobs`, as in 1.2.

## 7.3 Target limits in the realtime guides, and the codes `relkit check` reports

`apps/docs/content/docs/modules/realtime/providers.mdx` now has a section "Where each provider runs": the local and Redis providers are tested on Bun and Node in a server that keeps its process and connections; Vercel and Cloudflare Workers each get a row with the limit and the code `relkit check` reports. The provider table has a row for `durableObjectRealtime()`, marked Labs, and the section says why: `@relkit/cloudflare` and the Workers runtime are Labs (D8). The deployment guides (`vercel.mdx` "Realtime limits", `cloudflare.mdx`) already stated the same limits and are linked from the rows.

### Fixtures, 2026-11-30

Each fixture is `tests/compiler/fixtures/valid-minimal` with the workspace packages linked (as `tests/fixtures/cli/commands-core-fixture.ts` does), one public channel `hello.updates`, the realtime provider of the case and the target's marker file. `relkit check` is the built CLI (`bun packages/cli/dist/bin.js check`) run in the fixture.

| Fixture                  | Marker           | Realtime provider                   | Exit | Reported                                                                             |
| ------------------------ | ---------------- | ----------------------------------- | ---- | ------------------------------------------------------------------------------------ |
| `vercel-local`           | `vercel.json`    | `localRealtime()`                   | 1    | `RELKIT_VERCEL_REALTIME_PROVIDER_REQUIRED` at the channel, "uses the local provider" |
| `vercel-none`            | `vercel.json`    | none                                | 1    | `RELKIT_VERCEL_REALTIME_PROVIDER_REQUIRED`, "has no provider"                        |
| `vercel-redis`           | `vercel.json`    | `redisRealtime()` with a secret URL | 0    | nothing                                                                              |
| `workers-local`          | `wrangler.jsonc` | `localRealtime()`                   | 1    | `RELKIT_WORKERS_PROVIDER_UNSUPPORTED` at the config, "uses the local provider"       |
| `workers-none`           | `wrangler.jsonc` | none                                | 1    | `RELKIT_WORKERS_PROVIDER_UNSUPPORTED`, "has no provider"                             |
| `workers-redis`          | `wrangler.jsonc` | `redisRealtime()` with a secret URL | 1    | `RELKIT_WORKERS_PROVIDER_UNSUPPORTED`, "uses the redis provider"                     |
| `workers-durable-object` | `wrangler.jsonc` | `durableObjectRealtime()`           | 0    | nothing                                                                              |
| `container-local`        | none             | `localRealtime()`                   | 0    | nothing                                                                              |

Each code is the one the guide names for its row, and no other code was reported. The fixtures were removed afterwards. `packages/cli/tests/check-vercel-realtime.test.ts` and `check-workers-providers.test.ts`, which run the same pipeline in process, pass (7 tests). `bun scripts/user-text.ts` passes on the guide.

## 7.4 Realtime in Core

- `scripts/maturity-features.ts`: the row "Realtime" is `core`, with the note "The local and Redis providers, on Bun and Node; the Durable Object provider follows the Cloudflare Workers runtime". The note on "Provider and adapter contract" now reads "The realtime provider contract is Core with Realtime; the agent adapter contract follows its Labs feature".
- `packages/relkit/package.json`: `relkit.labs` lists only `agent-adapters`.
- The `@experimental` tag is gone from the 15 files of `packages/relkit/src/realtime` that carried it (77 tags); `rg @experimental packages/relkit/src/realtime` finds nothing.
- The six guides under `apps/docs/content/docs/modules/realtime` no longer set `labs: true`. `bun run generate` in `apps/docs` regenerated `api/realtime.mdx`, the maturity table, `labs-routes.json` and the roadmap status.
- `tests/unit/maturity.test.ts`: Realtime leaves the list of Labs features, and a new test asserts the row and the `relkit/realtime` area are `core`. The file passes (8 tests); before the regeneration it failed with "/docs/api/realtime is flagged Labs but documents Core feature Realtime".
- `apps/docs/browser/labs.spec.ts`: the badge test uses the AWS guide (Labs); a new test checks that none of the six realtime guides shows the badge and that the sidebar row has none; the maturity page test finds Realtime in the Core table. Run in 7.5.
- `.changeset/realtime-core.md` (`relkit`, minor).

`bun scripts/maturity.ts` passes (53 packages, 38 features).

## 7.5 Maturity, generated docs and the docs browser test

Run on this machine, 2026-11-30. During these runs the load came from other work on the machine (another project's Rust tests, then macOS daemons), so each result carries its load average (1, 5 and 15 minutes).

| Check                                                        | Result                                                             | Load before → after                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------- |
| `bun scripts/maturity.ts`                                    | passes, 53 packages, 38 features                                   | 31.9 (with `maturity.test.ts`)          |
| `tests/unit/maturity.test.ts`                                | 8 pass                                                             | 31.9                                    |
| `bun run generate:check` in `apps/docs` (concurrency 2)      | "Generated documentation is current", 9 122 s                      | 28.9 / 22.8 / 14.1 → 21.8 / 26.0 / 17.4 |
| `bun run build` in `apps/docs`                               | built, 126 s                                                       | 20.6 / 25.7 / 17.4 → 10.1 / 21.0 / 16.7 |
| Docs browser test, all 32 (`playwright.config.ts`)           | 23 pass, 9 fail, 152 s                                             | 3.3 / 12.6 / 14.0 → 6.5 / 10.9 / 13.1   |
| Rerun of the 4 `labs.spec.ts` tests and the 8 other failures | `labs.spec.ts` 4 pass; the 8 others fail again the same way, 111 s | 6.2 / 10.5 / 12.9 → 4.4 / 8.8 / 12.0    |

**Browser.** Playwright 1.63.0 wants `chromium_headless_shell-1243`, which is not installed here, and `playwright install chromium-headless-shell` timed out downloading it from `cdn.playwright.dev`, twice. The run used the repository's config unchanged except for `launchOptions.executablePath`, pointed at the installed `chromium_headless_shell-1254`, through a temporary config that was deleted afterwards.

**`labs.spec.ts`**, the test this change edits, passes in full: a Labs guide (AWS) shows the badge on the page and in the sidebar, the storage guide shows none, none of the six realtime guides shows the badge and the sidebar row has none, and the maturity page lists Realtime in the Core table. The first run failed the maturity test on a stale name in the spec, "Agent adapters (LangChain and DeepAgents)": the table has called the row "Agent adapters (LangChain, DeepAgents and AI SDK)" since 12305c4d2 (#175). The spec now uses the current name.

**The 8 other failures** are in the site's chrome, and none is on a realtime or maturity page:

- `content.spec.ts:6`: the page closes during the all-pages anchor check.
- `docs.spec.ts:22`: a search result for `/docs/learn/concepts/application` lacks the expected section.
- `docs.spec.ts:60`: the storage section of the sidebar is not open.
- `home.spec.ts:62` and `navigation.spec.ts:41`: a click or a key press on the mobile navigation times out.
- `navigation.spec.ts:4`: the sidebar has no "Home" link.
- `presentation.spec.ts:4`: the "Guides" link has no icon.
- `presentation.spec.ts:144`: `#mount-the-native-handler` is not scrolled into view.

Since 5060286e3, the commit before this phase, the docs diff touches only `browser/labs.spec.ts`, the six realtime guides, `api/realtime.mdx` and the generated maturity, Labs-routes and roadmap snippets. It changes no navigation, search, landing or layout source. No workflow runs these tests, so they predate this phase. A different headless shell build (1254 instead of 1243) may also explain some of them. They are left for a follow-up.

The preview server on port 3002 and the headless shell stopped with Playwright; nothing listens on 3002 afterwards. The Postgres container of 7.1 is stopped.
