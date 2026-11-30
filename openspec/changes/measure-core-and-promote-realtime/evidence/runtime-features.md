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
