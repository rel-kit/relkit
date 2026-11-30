# Agent suites in `runtime-features` (section 3)

The job was created by `measure-core-and-promote-realtime` (now archived). This change extends it. The branch has no pull request, so its CI runs are started with `gh workflow run checks.yml --ref feat/promote-agent-adapters` (design, phase 3 decision 5).

## What the job runs now

Every leg builds `@relkit/postgres...`, `@relkit/testing...`, `@relkit/langchain...` and `@relkit/ai-sdk...`, runs the five realtime and Postgres steps of the first change, and then the five agent steps below. Each step calls `scripts/runtime-features.sh <suite>` with `RUNTIME` set to the leg's kind, so a local run and a CI run use the same commands. Vitest runs with `--maxWorkers=1 --no-file-parallelism`: on Node through its own entry, on Bun through `bun x --bun vitest`.

| Step (`<suite>`)     | Files                                                                                                                                                         | Bun leg              | Node legs                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- | --------------------------------- |
| `agent-conformance`  | `integrations/packages/langchain/tests/conformance/agent-conformance.ts`, `integrations/packages/ai-sdk/tests/conformance/agent-conformance.ts` (new)         | `bun`                | `node --experimental-strip-types` |
| `agent-adapters`     | the Vitest suites of `@relkit/langchain` (79 files) and `@relkit/ai-sdk` (2 files), each with its package config                                              | `bun x --bun vitest` | Vitest on Node                    |
| `relkit-agents`      | `packages/relkit/tests/agents` (own config); `runtime-hono/agent-*`, `providers-local/agent-state*`, `providers-local/effect/agent-state-read-errors.test.ts` | `bun x --bun vitest` | Vitest on Node                    |
| `runtime-rpc-agents` | `tests/runtime-rpc/runtime-hono/agent-*`, `deepagent-*`, `graph-*`                                                                                            | `bun x --bun vitest` | Vitest on Node                    |
| `agent-restart`      | `tests/restart/agent-graph-restart.test.ts` (`bun:test`; its workers run on Node through `tsx`)                                                               | `bun test`           | skipped                           |

The path filter of `runtime-features-changes` now also matches `integrations/packages/langchain/` and `ai-sdk/`, the `agents`, `agent-adapters` and `graph` areas of `relkit` and their tests, the compiler's agent code (`normalize-agent-topology.ts`, `normalize-graph-agent.ts`, `normalize-pass-agents.ts`, `build-server-agents.ts`, `build-server-registration.ts`), the agent, DeepAgents and graph runtime-RPC tests, `fixture-client.ts` and `tests/restart/agent-graph*`. Checked against 14 sample paths: every agent path matches; `apps/docs/x.md` and `build-server-http.ts` do not. `actionlint` and `shellcheck` report nothing.

**Conformance modules.** Each imports the built adapter package (`@relkit/langchain` and `/runtime`, `@relkit/ai-sdk` and `/runtime`) and runs the seven cases of `@relkit/testing/agents-conformance` with a scripted model (`FakeToolCallingModel`, `MockLanguageModelV4`), then requires every case to pass. Seen to fail: with `agUiEvents` changed to emit nothing for a `tool-call` frame (`packages/relkit/src/agent-adapters/adapter-events.ts`, rebuilt), both modules exit 1 in `assertConformance` on Node 22.23.2; after the revert and a rebuild they pass again.

## 3.1 A failing step leaves the HTTP metric unchanged

Run [46530708431](https://github.com/rel-kit/relkit/actions/runs/46530708431) (dispatch, head `2f5de3d33`) ended each `runtime-features` leg with a step that runs `exit 1`, added in `2f5de3d33` and removed in the next commit.

| Leg        | `runtime-features` job | Agent steps | Deliberate step | `runtime-http` job | Recorded HTTP result (artifact `metrics-runtime-http-*`) |
| ---------- | ---------------------- | ----------- | --------------- | ------------------ | -------------------------------------------------------- |
| Bun 1.3.10 | failure (142243561489) | success     | failure         | success            | `outcome: success`, bun                                  |
| Node 22    | failure (142243561074) | success     | failure         | success            | `outcome: success`, node                                 |
| Node 24    | failure (142243560967) | success     | failure         | success            | `outcome: success`, node                                 |

The metrics report of the same run (`metrics-report-2f5de3d33…`) has `runtimes-http` "met", value "Bun 1.3.10, Node 22, Node 24".

## 3.2 to 3.4 Results in CI and on this machine

CI, run 46530708431, every agent step `success`:

| Step                 | Bun 1.3.10                | Node 22.23.5              | Node 24.22.3              |
| -------------------- | ------------------------- | ------------------------- | ------------------------- |
| `agent-conformance`  | LangChain 7/7, AI SDK 7/7 | LangChain 7/7, AI SDK 7/7 | LangChain 7/7, AI SDK 7/7 |
| `agent-adapters`     | 217 and 10 tests passed   | 217 and 10                | 217 and 10                |
| `relkit-agents`      | 27 and 40 tests passed    | 27 and 40                 | 27 and 40                 |
| `runtime-rpc-agents` | 19 tests passed           | 19                        | 19                        |
| `agent-restart`      | 1 pass                    | skipped (Bun leg only)    | skipped                   |

Each conformance module ends with its own line, for example "AI SDK agent conformance passed on node 22.23.5", which names the runtime that ran it.

The same steps on this machine (Apple silicon, 10 cores, 16 GB; Bun 1.3.10, Node 22.23.2 and 24.22.2 from nvm), 2026-12-01, load average 5 to 6.6 from other work: every step exits 0 with the same counts; the suites take 60.0 s on Bun, 67.0 s on Node 22 and 67.0 s on Node 24.

**3.4, what each leg proves** through `relkit/runtime-hono` (`createApp`), over HTTP and WebSocket:

- **Runs:** `agent-rpc.test.ts` (an echo agent's run is accepted once, idempotently across transports, and its thread is restored), `deepagent-resume-rpc.test.ts`.
- **Streams:** `packages/relkit/tests/runtime-hono/agent-protocol.test.ts` ("AG-UI endpoint emits a parser-compatible stream"), `agent-protocol-replay.test.ts` (replay from a cursor; cancelling the SSE iterator leaves the run running), `agent-rpc.test.ts` (`relkit.agent.observe` and its gap after a provider reset).
- **Waits for an approval:** `agent-approval-rpc.test.ts`, `deepagent-resume-rpc.test.ts` (DeepAgents human input persisted and resumed without native identifiers), `graph-resume-rpc.test.ts`.
- **Stops:** `agent-rpc.test.ts` `verifyEchoStop` (a graceful stop from another generation cancels the held run and keeps its history), `agent-generation-rpc.test.ts` (generation retirement interrupts its run).
- **Resumes after a restart:** `graph-resume-restart.test.ts` (a runtime recreated on the same state root admits one of two competing resumes and publishes one terminal output) on every leg; on the Bun leg also `tests/restart/agent-graph-restart.test.ts`, with competing worker processes and a SQLite checkpointer.

## 3.5 Time of each leg

CI, run 46530708431, from the job's start to its end, with the suites of both changes:

| Leg        | Set-up, install, build | Realtime and Postgres steps | Agent steps | Leg        |
| ---------- | ---------------------- | --------------------------- | ----------- | ---------- |
| Bun 1.3.10 | 48 s                   | 33 s                        | 75 s        | 2 min 40 s |
| Node 22    | 50 s                   | 35 s                        | 77 s        | 2 min 46 s |
| Node 24    | 48 s                   | 44 s                        | 118 s       | 3 min 31 s |

The agent steps are 35 s, 45 s and 73 s of the adapter packages' suites (the largest step on every leg), 12 to 19 s of `relkit-agents`, 17 to 25 s of `runtime-rpc-agents`, 11 s of the restart test on Bun and under 1 s of conformance. Every leg stays under eight minutes, with at least 4.5 minutes left; the job is not split. The deliberate step took under 1 s, so the figures are those of the job without it.

**Confirmation without the deliberate step.** Dispatched run [46533827878](https://github.com/rel-kit/relkit/actions/runs/46533827878) on `2daa78358`: all three `runtime-features` legs and all three `runtime-http` legs succeeded. Leg times: Bun 1.3.10 2 min 53 s, Node 22 3 min 34 s, Node 24 2 min 46 s, all under eight minutes. The times move by about 45 s from run to run on the same commands.
