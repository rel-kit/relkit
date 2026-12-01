# Section 9: proof

Run on the development machine, 2026-12-01, on branch `feat/promote-agent-adapters`. Bun 1.3.10, Node 24.22.2. Decisions: `design.md`, "Decisions made in phase 9".

## 9.1 Changesets

The changes of phases 1 to 8 already had changesets for the ranges (`agent-upstream-ranges.md`), the Redis layout (`redis-agent-state-threads.md`), streaming (`agent-turn-streaming.md`, `ai-sdk-streaming-server.md`) and the resume admission (`agent-resume-without-langchain.md`). This phase adds:

| Changeset                           | Packages                                                         | What it says                                                                                                                                                                                          |
| ----------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `agent-public-surface.md`           | `relkit`, `@relkit/langchain`, `@relkit/ai-sdk`                  | Every export the review of 4.1 removed, grouped by entry, with its replacement (`relkit/agents`, `./runtime`, `./continuation-validation`, `invokeAgent`) or "no replacement: internal". 248 entries. |
| `agent-adapters-core.md`            | `relkit`, `@relkit/langchain`, `@relkit/ai-sdk`, `create-relkit` | The Core move: protocol version 1, the six ranges, the tags and `relkit.labs` removed, the Workers limit, the creator's catalog.                                                                      |
| `agent-ag-ui-mapping.md`            | `relkit`                                                         | One AG-UI mapping for the server and the conformance suite, and where it changed.                                                                                                                     |
| `agent-adapter-install-boundary.md` | `@relkit/cli`, `@relkit/langchain`                               | An application installs only the adapter it uses; `relkit build` prints warnings; typed `createDeepAgent` calls and `isCommand`.                                                                      |
| `langchain-respond-decision.md`     | `@relkit/langchain`                                              | Defect found by 9.3: the `respond` decision of `langchain` 1.6.                                                                                                                                       |
| `agent-native-thread-scope.md`      | `relkit`                                                         | Defect found by 9.3: the native thread is scoped to the owner and agent; upgrade note.                                                                                                                |
| `agent-bucket-backend-resume.md`    | `@relkit/cli`                                                    | Defect found by 9.3: a DeepAgents agent with a bucket backend resumes on the server.                                                                                                                  |

`bun run changeset status` passes and lists the packages of the fixed group for a minor release.

## 9.3 Agents, graph workflows and DeepAgents on a created project and on commerce

### Method

`evidence/proof-harness/` holds every script; `design.md` phase 9, decisions 1 to 3, says why the copies differ from the shipped sources.

1. Every publishable package of this branch is packed with `bun pm pack`.
2. **Created project:** `create-relkit proof-agent --template agent`, plus three agents in `src/services/hello/agents/` (`created-agents/`): `hello.proof-assistant` (LangChain agent, `humanInTheLoopMiddleware` on a native tool), `hello.proof-review` (graph workflow, `interrupt()`), `hello.proof-deep` (DeepAgents, `interruptOn`). All three use a Postgres checkpointer and a scripted model whose next turn depends only on the messages, so a restarted process continues it.
3. **Commerce:** a copy of `examples/commerce` with its own three agents (`orders.order-support`, `orders.order-review`, `orders.order-deep`), a Postgres checkpointer, `humanInTheLoopMiddleware` on `order_status`, `interruptOn: { task: true }` on the delegation, and its two AWS-only resources bound to local MinIO and Redis (`commerce-copy.diff`). It runs with Redis agent state and realtime, MinIO buckets (the DeepAgents workspace bucket included), SQLite and a self-hosted Inngest server.
4. `prepare.ts` points every RelKit package at its tarball (with `overrides`) and pins one upstream set; `bun install`, `relkit check` (and for the created project `typecheck` and its tests once per set).
5. `run.sh` builds with `relkit build --runtime <bun|node>`, starts the built server in production mode, and `proof-harness.ts` uses `@relkit/client` over HTTP: each agent runs until it waits for an approval and its waiting revision is recorded; the server is stopped (SIGTERM) and started again; each thread loads at the same waiting revision, is resumed with its reply (`{ decisions: [{ type: "approve" }] }`, or `true` for a graph) and finishes with its expected answer.
6. `sweep.sh` runs all legs. Docker: Postgres 17, Redis 7, MinIO, Inngest.

| Set         | `langchain` | `@langchain/core` | `@langchain/langgraph` | `deepagents` | `langsmith` | checkpoint-postgres |
| ----------- | ----------- | ----------------- | ---------------------- | ------------ | ----------- | ------------------- |
| Lower bound | 1.5.10      | 1.2.9             | 1.4.14                 | 1.13.3       | 0.10.8      | 1.0.5               |
| Newest      | 1.6.8       | 1.5.1             | 1.7.5                  | 1.17.1       | 0.14.1      | 1.1.4               |

The newest set is `scripts/upstream-agents.ts select --set newest` on 2026-12-01. `langsmith` 0.14.1 is above "tested through" (0.14.0), so `relkit check` and the server print `RELKIT_DEPENDENCY_VERSION_UNTESTED` for it, as D2 requires.

### Result

Every leg passes: each agent waits, the waiting revision survives the restart, and the resumed run succeeds (`runs=waiting,succeeded`).

| Project  | Set    | Bun                      | Node 24                  |
| -------- | ------ | ------------------------ | ------------------------ |
| Created  | lower  | agent, graph, DeepAgents | agent, graph, DeepAgents |
| Created  | newest | agent, graph, DeepAgents | agent, graph, DeepAgents |
| Commerce | lower  | agent, graph, DeepAgents | agent, graph, DeepAgents |
| Commerce | newest | agent, graph, DeepAgents | agent, graph, DeepAgents |

Answers after the resume: created `finished`, `{"result":"Publish approved"}`, `finished`; commerce `Order demo-1 is ready.`, `{"result":"approved"}`, `The inventory specialist confirmed availability.`

### Defects the proof found, fixed in this phase

1. **`respond` decision (`langchain` 1.6).** The created assistant failed on the newest set with "Graph interruption has no pending requests". Fixed; `design.md` phase 9, decision 4.
2. **Native threads were not scoped (present on `main`).** Two visitors (`relkit_visitor` cookies `alice` and `bob`) running `hello.proof-assistant` on the same public thread wrote one LangGraph thread: the checkpoint of the public ID held both visitors' messages. After the fix, `leak-check.sh` finds no checkpoint under the public ID and both visitors resume their own run. Decision 5.
3. **A DeepAgents agent with a bucket backend could not resume on the server (present on `main`).** Commerce's `order-deep` waited, then every resume failed with `RELKIT_INPUT_VALIDATION` on `message`. Fixed; decision 7. The first version of the fix declared its schema at the generated module's top level, which the generated server reaches after `bindAgents()` runs; the commerce start failed with "Cannot access before initialization", and the schema now lives inside `bindAgents`.

### Observed, not fixed here

- **The local agent-state provider times out once its file is large.** The created project uses `localAgentState()`, which keeps every thread in one JSON file and rewrites it under a lock that a caller waits for at most 5 s. After about 60 proof threads the file held 2.7 MB and every request of the restarted server failed with `Local state lock timed out.` (a 500 on `relkit.agent.run` or `relkit.agent.load`); stopped servers also left `agent-state.json.<pid>.<uuid>.tmp` files and the lock directory. Each created-project leg therefore starts from an empty `.relkit/state`; the restart inside a leg keeps its state. Commerce uses Redis and is not affected. Follow-up: the local provider's limits and its stop during a write.
- **The production server logs nothing to the terminal for a failed run.** The cause of each defect above was found by running the unbundled server and instrumenting the copy's `node_modules`.

## 9.2 Suites

Run after the fixes of 9.3, one at a time, with Turbo at concurrency 2.

| Command                     | Result                                                                                  | Time        |
| --------------------------- | --------------------------------------------------------------------------------------- | ----------- |
| `bun run prepush`           | passes (second run; the first found the finding below)                                  | 11 min 10 s |
| `bun run test:types`        | passes: 247 tests and the editor assertions                                             | 28 s        |
| `bun run test:packages`     | passes                                                                                  | 16 min 5 s  |
| `bun run test:runtime-rpc`  | passes (second run): Vitest 27 files, 76 tests, 2 skipped; `bun test` 3 files, 10 tests | about 45 s  |
| `openspec validate --specs` | 40 passed, 0 failed                                                                     | 1 s         |

Three failures, all fixed:

1. **Repository hygiene** (prepush) found machine-specific paths in `evidence/proof-harness/prepare.ts` and `sweep.sh`. They read `RELKIT_REPO` and `PROOF_DIR` instead.
2. **`test:runtime-rpc` handed the three Bun-only `realtime-*.bun.test.ts` twins to Vitest** ("Cannot find package 'bun:test'"); they arrived with rel-kit/relkit#207 and fail the same way on `main`. The script now excludes `*.bun.test.ts` from Vitest and runs them with `bun test`, as `scripts/runtime-features.sh` does.
3. **CodeQL on the pull request** (8 alerts: request forgery and path injection) traced the proof harness's command-line and environment input into `fetch`, `@relkit/client` and file reads. The harness keeps its arguments but now takes the base URL from a fixed list of loopback origins, keeps the state file inside the working directory, accepts only the known visitors and sets, and reads the root `package.json` and the upstream sets from copies `sweep.sh` places next to it. `prepare.ts` then wrote the same manifest as before, and the created project leg on the newest set and Bun passed again with the changed harness.
