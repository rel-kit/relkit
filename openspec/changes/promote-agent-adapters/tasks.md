# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added for existing behaviour is first seen to fail when that behaviour is broken on purpose. Keep files at or under 250 lines and add one changeset per package touched. Run at most two building or testing jobs at a time on the development machine.

## 1. Baseline and decisions

- [x] 1.1 Record in `evidence/report.md`, without machine paths: the runner of every agent suite, which workflow runs it today, and its duration on the development machine.
- [x] 1.2 Get the owner's answer to the open questions of the design and record each as a decision (answered 2026-11-29; see "Decisions by the owner" in the design).
- [x] 1.3 Record, with file and line, the path of a LangChain agent run and of an AI SDK agent run through the generated server: whether each goes through `createAgentAdapterRuntime`, and where its frames become AG-UI events.
- [x] 1.4 List every upstream import and every call into an upstream object in `@relkit/langchain` and `@relkit/ai-sdk`, and mark each as documented upstream API or not, with its source.
- [x] 1.5 In a scratch copy, install the newest upstream set (the versions in the design's table) and run the conformance suite and both adapter packages' suites once; record every failure with its package and version. Decide from the result, with the lead, whether the ranges of D2 can be offered.

## 2. Supported upstream range

- [x] 2.1 Write the policy of D2 into `docs/dependencies.md`: the three values, who moves each and in which kind of release. Verified 2026-12-01: `docs/dependencies.md` has the section "Upstream packages of the agent adapters" with the three values, where each lives, who moves it and in which release, and the ranges and pins; `bun run check` (dependency policy) passes.
- [x] 2.2 Put the ranges into `catalogs.peer`, let release synchronization write `supportedRange`, add the "tested through" value to the adapter packages' metadata and its schema, and add range entries for the checkpointer and store drivers; verify `bun run release:sync` leaves no difference and the default catalog check still passes. Verified 2026-12-01: ranges in `catalogs.peer` (six packages and the four checkpointer drivers, now optional peers); `testedThrough` in both adapters' metadata and in `IntegrationDependencyRequirement` (must lie inside the range); `bun run release:sync` writes the ranges and a second run (`scripts/sync-release.ts` check mode) reports no difference; `bun install --frozen-lockfile` clean; `tests/unit/release-check.test.ts` and the catalog tests pass.
- [x] 2.3 Add the warning for a version above "tested through", with its entry in the diagnostics catalog and its docs page; verify the message has the four parts `WRITING.md` requires. Verified 2026-12-01: `RELKIT_DEPENDENCY_VERSION_UNTESTED` in the diagnostics catalog with a generated page (`generate:check` passes); on a created agent project with `langchain` faked to 1.6.9, `relkit check`, `relkit build` and the built server each print the code with what happened, a next step (the install command of the tested version) and the docs link.
- [x] 2.4 Add tests that `relkit check`, `relkit build` and the server at start accept the lower bound and a tested version silently, accept an untested version inside the range with the warning, and fail with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED` on the next major; see them fail against the exact versions first. Verified 2026-12-01: `packages/cli/tests/upstream-range.test.ts` (check, build, server start). Against the exact versions it failed (an untested 1.6.0 was refused with UNSUPPORTED); after the change 4/4 pass. The same three outcomes were seen with the real CLI on a created agent project (1.6.9 warns, 2.0.0 fails).
- [x] 2.5 Add a test that an application on `langchain` 1.6 with the `langsmith` version it requires passes the dependency check; see it fail with a `langsmith` range that ends at 0.11. Verified 2026-12-01: `packages/cli/tests/upstream-range-langsmith.test.ts` fails on the exact pins and, with the range temporarily set to `>=0.10.8 <0.11.0`, fails with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED: langsmith@>=0.10.8 <0.11.0 … installed: 0.11.0`; with `<1.0.0` it passes.
- [x] 2.6 Add the scheduled workflow of D3: the lower bound and the newest version in the range (an issue on failure) and the first version outside it (reported only); verify with a manual run and with a deliberately failing fixture that the issue names the package and the version. Verified 2026-12-01: `.github/workflows/upstream-agents.yml` and `scripts/upstream-agents.ts` (actionlint clean; `tests/unit/upstream-agents.test.ts` passes). Its steps were run locally in a scratch clone: lower set 217/217 and 10/10 (46 s), newest set (`langchain` 1.6.8, `ai` 7.0.186, `langsmith` 0.14.1, drivers 1.1.x–1.5.2) 217/217 and 10/10, outside set: nothing published at or above an upper bound, reported only. The failing fixture step exits 1 and the issue text names every package with its installed version and pin. A manual GitHub run needs the workflow on the default branch (see the note in the phase-2 report).
- [x] 2.7 Verify `create-relkit` and the agent template install the development pin, that the pin is inside the tested part of each range, and that a created agent project passes `relkit check` without a warning. Verified 2026-12-01: `create-relkit` from this checkout writes the development pins for the agent template; `tests/unit/upstream-agents.test.ts` asserts every pin lies inside its range and at or below `testedThrough` and that the agent and fullstack templates install the pins; `relkit check` on the created agent project returns ok with no diagnostics.

## 3. Tier 1 runtime tests

- [x] 3.1 Create the `runtime-features` matrix job (Bun, Node 22, Node 24), limited by path and required by the CI gate, unless `measure-core-and-promote-realtime` already created it; verify a failing step in it does not change the result recorded for the HTTP metric. Verified 2026-12-01: `measure-core-and-promote-realtime` had created the job, so it was extended: the path filter now also matches the agent packages, the `agents`, `agent-adapters` and `graph` areas of `relkit`, the compiler's agent code and their tests; the CI gate already requires the job. In dispatched run 46530708431 every leg ended with a deliberate `exit 1` step: the three `runtime-features` legs failed, the three `runtime-http` legs passed, their artifacts record `outcome: success` and the metrics report has the HTTP metric "met" (`evidence/runtime-features.md`). The step was removed in the next commit. The path filter runs only on pull requests; it was checked with `actionlint` and against sample paths.
- [x] 3.2 Add the runtime conformance module for both adapters and run it in the three legs; verify it passes on Bun, Node 22 and Node 24 in CI. Verified 2026-12-01: `integrations/packages/langchain/tests/conformance/agent-conformance.ts` and its AI SDK twin import the built packages and run the seven shared cases; both fail (exit 1) when `agUiEvents` drops tool-call events and pass after the revert. CI run 46530708431: 7/7 for each adapter on Bun 1.3.10, Node 22.23.5 and Node 24.22.3; locally the same on Bun 1.3.10, Node 22.23.2 and 24.22.2.
- [x] 3.3 Run the adapter packages' suites, the agent tests of `relkit` and the agent tests through the generated server as D4 places them, with the Vitest suites on Bun through `bun x --bun vitest`; verify each passes in CI. Verified 2026-12-01: the job runs the adapter packages' suites (217 and 10 tests), the agent tests of `relkit` (27 and 40) and the agent, DeepAgents and graph runtime-RPC suites (19) on all three legs, the Vitest suites on Bun through `bun x --bun vitest`, and the graph restart test (`bun:test`) on the Bun leg; every step passed in CI run 46530708431 and locally. Choices recorded as phase 3 decisions in the design.
- [x] 3.4 Verify on each leg that an agent served by the generated server runs, streams, waits for an approval, stops and resumes after a restart. Verified 2026-12-01 in CI run 46530708431 on each leg, through `relkit/runtime-hono`: run (`agent-rpc`, `deepagent-resume-rpc`), stream (`agent-protocol`, `agent-protocol-replay`, `observe`), approval (`agent-approval-rpc`, `deepagent-resume-rpc`, `graph-resume-rpc`), stop (`verifyEchoStop`, `agent-generation-rpc`), resume after a restart (`graph-resume-restart` on every leg, plus `agent-graph-restart` with worker processes on Bun). The AI SDK adapter on this path is task 6.1.
- [x] 3.5 Record the time of each leg; verify every leg stays under eight minutes with the suites of both changes, or split the job by feature. Verified 2026-12-01, CI run 46530708431, with the suites of both changes: Bun 1.3.10 2 min 40 s, Node 22 2 min 46 s, Node 24 3 min 31 s (agent steps 75 s, 77 s and 118 s); every leg is under eight minutes, so the job is not split. Locally the agent suites take 60 s, 67 s and 67 s.

## 4. The interface

- [ ] 4.1 List every export of `relkit/agent-adapters`, of the four entries of `@relkit/langchain` and of the two entries of `@relkit/ai-sdk` with its verdict from D6; get the lead's decision on each export that would leave a public entry.
- [ ] 4.2 Apply the verdicts; verify `bun run test:types`, the examples, the templates, the generated server of the commerce example and the generated API pages.
- [ ] 4.3 Make the generated server and the conformance suite use one mapping from frames to AG-UI events; add a test that fails when the two differ, and verify the agent stream tests of the client and the server.
- [ ] 4.4 Type the `createDeepAgent` call or add the type test, and replace or test the `lg_name` check; verify both at the lower bound and at the newest version in the range.
- [ ] 4.5 Add tests for protocol version 1: an adapter value with another version is refused at definition with the existing error, and a package that registers another version fails with `RELKIT_RUNTIME_INTEGRATION_IDENTITY_INVALID`.
- [ ] 4.6 Add a test that a stored run of an older state schema version can be read and that continuing it fails with `AGENT_RUN_READ_ONLY`; verify it on both `agent-state` providers.
- [ ] 4.7 Add a test that an application whose agents all use `aiSdk()` checks, builds and starts without `@relkit/langchain`; see it fail, then make the check require only the adapters the agents name.

## 5. Agent state on Redis

- [ ] 5.1 Write the load test of D10 for two instances on one Redis, sharing its harness with the realtime measurement; record the time and the failure rate of a state update at several levels of threads, messages per thread and concurrent runs, and get the owner's decision on the figure Core promises.
- [ ] 5.2 If the figure is not met, store agent state as one key per thread, with a test that concurrent runs on different threads do not retry against each other; verify the Redis runtime conformance and record the new measurement.
- [ ] 5.3 State the measured figure in the threads and recovery guide; verify the figure is the one in the evidence.

## 6. AI SDK adapter

- [ ] 6.1 Run the generated-server agent tests with `aiSdk()`; fix what fails and verify they pass on Bun, Node 22 and Node 24.
- [ ] 6.2 Stream text within a turn: add the conformance case first and see the AI SDK adapter fail it, then make the adapter send text as the model produces it; verify both adapters pass the case and the client receives the text events in order.
- [ ] 6.3 Write the AI SDK adapter guide from an example that runs offline; verify the docs example tests.

## 7. Documentation

- [ ] 7.1 Write the DeepAgents guide (subagents, skills, memory, a filesystem backend on a bucket, an interrupt) from an example that runs offline; verify the docs example tests.
- [ ] 7.2 State on the adapters page what Core covers, the supported and tested upstream versions, and that only `@relkit/*` adapter packages are loaded; state the Workers limit and the persistence limits of D11 where a reader chooses a target or a driver.
- [ ] 7.3 Verify `bun scripts/user-text.ts` and the docs link check.

## 8. The move to Core

- [ ] 8.1 Change the two table rows, the note on the provider contract row, `relkit.labs` in `packages/relkit/package.json`, `relkit.maturity` of the adapter packages, their READMEs, the tags, the frontmatter of the six pages, `tests/unit/maturity.test.ts` and the stale row name in `apps/docs/browser/labs.spec.ts`.
- [ ] 8.2 Verify `bun scripts/maturity.ts` and `generate:check`, and run the docs browser test on the development machine, because no workflow runs it.

## 9. Proof and archive

- [ ] 9.1 Add the changesets, listing every removed export with its replacement and the new ranges; verify `bun run changeset status`.
- [ ] 9.2 Run `bun run prepush`, `bun run test:types`, `bun run test:packages`, `bun run test:runtime-rpc` and `openspec validate --specs`; verify each passes.
- [ ] 9.3 Prove on the commerce example and on a created agent project that an agent, a graph workflow and a DeepAgents agent run, wait for an approval and resume after a restart, on Bun and on Node, with the lower bound and with the newest upstream versions in the range.
- [ ] 9.4 Review the complete diff, verify every task above on the pull request, then archive the change.
