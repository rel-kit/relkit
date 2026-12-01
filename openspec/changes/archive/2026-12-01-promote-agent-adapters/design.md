# Design

## Context

The lead review plan (D16 of `2026-11-07-adopt-lead-review-plan`) split agent execution in two. RelKit owns the agent definition, tools, access rules, state, approvals, streaming and traces, and runs them in one shared loop. An adapter supplies one model turn and its native options. The plan kept the interface Labs because "making their contracts Core would freeze APIs whose features may still change", and said that promoting the contract is part of promoting the features. This change is that promotion.

What was read before this design was written:

- **The interface.** `relkit/agent-adapters` exports `defineAgentRuntime`, `createAgentAdapterRuntime` (the shared loop), `createAgentToolBridge`, `agUiEvents`, `AgentAdapterError` and the types of the run, stream, resume and stop contract. `protocolVersion` is the literal `1`: `defineAgentRuntime` writes it, `isAgentRuntimeAdapter` requires it, and the compiler fails with `RELKIT_RUNTIME_INTEGRATION_IDENTITY_INVALID` when a package does not register the capability, adapter and version an agent needs. It is separate from `AGENT_STREAM_VERSION` and `AGENT_STATE_SCHEMA_VERSION`, both `2`; a stored run with another state version is served read-only.
- **The event mapping.** `agUiEvents` is called by the conformance suite in `@relkit/testing` and by nothing else. The generated server encodes its stream in `runtime-hono/agent-protocol-encoding.ts`. The mapping that is tested is not the one a client receives.
- **Loading.** The generated server imports `@relkit/<integrationId>/runtime` for each adapter an application uses, and `langchain` when an agent names none. Only packages in the `@relkit` scope can therefore be loaded.
- **The dependency check.** `relkit check` adds `@relkit/langchain` to the packages it requires whenever a source file has an agent binding (`check-dependencies.ts`). An application whose agents all use `aiSdk()` is still told to install it.
- **Upstream versions.** `supportedRange` accepts a semver range and is tested with `satisfies`; outside it, `relkit check`, `relkit build` and the server at start fail. The LangChain packages and `langsmith` are exact versions in the root catalog, which refuses an entry that is not exact; `ai` is pinned in the adapter package itself. `catalogs.peer` already holds ranges, for TanStack and React. `relkit doctor` and `create-relkit` do not read `supportedRange`; `create-relkit` and the agent template install the catalog versions.
- **How far upstream has moved** (npm, 2026-11-29):

  | Package                | Tested    | Newest    |
  | ---------------------- | --------- | --------- |
  | `langchain`            | `1.5.10`  | `1.6.8`   |
  | `@langchain/core`      | `1.2.9`   | `1.5.1`   |
  | `@langchain/langgraph` | `1.4.14`  | `1.7.5`   |
  | `deepagents`           | `1.13.3`  | `1.17.1`  |
  | `ai`                   | `7.0.153` | `7.0.184` |
  | `langsmith`            | `0.10.8`  | `0.14.0`  |

  `deepagents` has had 18 minor releases in its 1.x line. `ai` published 5.0 in July 2025, 6.0 in December 2025 and 7.0 in June 2026. The newest `langchain`, `@langchain/core` and `deepagents` each require `langsmith >=0.11.0 <1.0.0`. Nobody has run RelKit's suites against the newest set.

- **`@relkit/langchain`.** Four entries: `.`, `./runtime`, `./continuation-validation` and `./testing`. 46 of 169 source files carry the tag. No deep import into an upstream `dist` folder and no patch of an upstream object was found. It uses `streamEvents` with `version: "v3"` and `getState` with `subgraphs: true`.
- **`@relkit/ai-sdk`.** Two entries. One `generateText` call per turn with tools declared without `execute`. Its only native option is `model`. Its two test files are the shared conformance cases with a mock model and a test that the templates do not install the AI SDK.
- **Where agents run.** `agent-state` has two providers, local and Redis, both in Core packages. The Redis provider keeps all agent state of a profile as one JSON value under one key: every update reads the value, rewrites it with a compare-and-set script, retries for five seconds on a conflict and then fails (`state-store.ts`). On Cloudflare Workers no provider is allowed and `relkit check` reports `RELKIT_WORKERS_PROVIDER_UNSUPPORTED`. Graph and DeepAgents persistence uses LangGraph's own savers and stores, declared with `defineCheckpointerDb` and `defineMemoryDb`.
- **CI.** The agent suites are in no workflow. `checks.yml` already runs one Vitest file on Bun with `bun x --bun vitest`. No workflow runs the docs browser tests. The agent evaluation that the metrics page reports grades coding agents that use RelKit's skills; it does not test these features and is not part of this change.

## Goals and non-goals

**Goals**

- An application can depend on its agents across RelKit releases and across upstream patch and minor releases.
- A break caused by upstream is found by a scheduled CI job, not by an application.
- The interface that is frozen is the one production uses and both adapters are tested against.

**Non-goals**

- A third adapter, or adapters outside the `@relkit` scope.
- Emulating Python-only APIs, LangSmith Agent Server or structured-agent message conversion, as the native runtime guide already says.
- An `agent-state` provider on Cloudflare Workers or on Postgres.
- Calls to a paid model provider in CI. Every model stays scripted, as today.
- Making an external effect of a resumed node happen exactly once.
- The coding-agent evaluation and its metric.

## Decisions

### D1: What Core promises for an adapter

Three surfaces follow semantic versioning from 1.0:

1. `relkit/agent-adapters`: the exports that remain after D6.
2. `@relkit/langchain`: `langchain()` and its options, the graph authoring API (`defineGraph`, `defineGraphNode`, edges, subgraphs, interruption), the persistence declarations, `langchainModel`, and the `./testing` entry.
3. `@relkit/ai-sdk`: `aiSdk()` and its options.

The promise covers the names and shapes RelKit defines. A value whose type comes from upstream, such as a LangChain middleware, a LangGraph saver or an AI SDK model, follows upstream within the supported range. The generated API pages already separate the two, because native options live only inside the adapter value.

### D2: A supported range with a tested part and an untested part

The first step is a measurement, not a choice: task 1.5 installs today's newest upstream set in a scratch copy and runs the adapter suites once. The result decides whether the ranges below can be offered at all, and is recorded in the evidence.

Each upstream package gets three values:

| Value          | Meaning                                                                             | Where it lives                              |
| -------------- | ----------------------------------------------------------------------------------- | ------------------------------------------- |
| Lower bound    | The lowest version the scheduled job tests. It moves only by a deliberate decision. | `catalogs.peer`, copied to `supportedRange` |
| Tested through | The highest version the scheduled job has passed with.                              | the adapter package's `relkit` metadata     |
| Upper bound    | The next upstream major. A version at or above it fails as an unsupported version.  | `catalogs.peer`, copied to `supportedRange` |

- A version between the lower bound and "tested through" is accepted silently.
- A version above "tested through" and below the upper bound is accepted with a warning that names the package, the installed version and the highest tested one. The application runs; `relkit check` says that nobody has tested the combination.
- The development pin in the default catalog stays exact and is what every pull request installs. It is no longer the lower bound, so a routine update of the pin does not force an application to upgrade.

Proposed ranges, with today's tested version as the lower bound:

| Package                | Range              |
| ---------------------- | ------------------ |
| `langchain`            | `>=1.5.10 <2.0.0`  |
| `@langchain/core`      | `>=1.2.9 <2.0.0`   |
| `@langchain/langgraph` | `>=1.4.14 <2.0.0`  |
| `deepagents`           | `>=1.13.3 <2.0.0`  |
| `ai`                   | `>=7.0.153 <8.0.0` |
| `langsmith`            | `>=0.10.8 <1.0.0`  |

- `langsmith` takes the upper bound that the LangChain packages themselves declare. A narrower bound would refuse the `langsmith` version the newest `langchain` requires.
- The LangGraph checkpointer and store drivers get ranges by the same rule.
- `create-relkit` and the agent template install the development pin, which is always inside the tested part.

Moving a value:

- **Tested through** moves in a pull request when the scheduled job passes with a newer version.
- **Raising the lower bound** within the major is allowed in a RelKit minor release, is listed in the changelog, and is done only when a version below it cannot be supported.
- **Adding an upstream major** is a RelKit minor release when the adapter's API does not change. `ai` has published a major about every six months, so this is routine work, not an exception.
- **Dropping an upstream major** follows the deprecation window: a warning for one minor release, then removal.

- **Alternative:** keep exact versions and release RelKit for each upstream release. Rejected: updates are manual, and an application could not take an upstream security fix before RelKit released.
- **Alternative:** end the range at the highest tested version. It never accepts an untested version, but it has the same cost as exact versions for an application that needs a newer patch. Kept as the fallback for a package whose untested releases break often.
- **Alternative:** an open range without a warning. Rejected: a released RelKit would accept a version that later turns out to break, and say nothing.

### D3: The lower bound and the newest version are tested on a schedule

- **Development pin:** every pull request, as part of D4, because it is what the lockfile installs.
- **Lower bound and newest version in the range:** a scheduled workflow installs each set, runs the conformance suite and the adapter packages' suites, and on failure opens or updates one issue that names the package and the version. It follows the creation canary: it never fails a pull request. A pass with a version newer than "tested through" is what allows that value to move.
- **First version outside the range:** the same workflow runs the suites against it and reports the result without failing. It tells the maintainers whether the next major can be added.

### D4: The agent suites run in their own matrix job

| Suite                                                               | Runner today                   | Where it runs after this change                                       |
| ------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------- |
| Agent conformance, both adapters (`@relkit/testing`)                | adapter package tests          | Bun, Node 22 and Node 24                                              |
| `integrations/packages/langchain/tests` and `ai-sdk/tests`          | to be recorded in the baseline | every leg its runner supports, and at least one in every pull request |
| `packages/relkit/tests/agents` and `runtime-hono/*agent*`           | to be recorded in the baseline | every leg its runner supports                                         |
| `tests/runtime-rpc/runtime-hono/agent-*` and `deepagent-resume-rpc` | Vitest                         | Node 22 and Node 24, and Bun through `bun x --bun vitest`             |
| `tests/restart/agent-graph-restart.test.ts`                         | `bun:test`                     | Bun leg                                                               |

"Tested on every Tier 1 runtime" means that an agent served by the generated server runs, streams, waits for an approval, stops and resumes on each of the three. The baseline task records which runner each suite really uses before the workflow is changed.

The suites do not go into `runtime-http`. That job records the result of the HTTP suite for the metrics report, and a failing agent test must not turn the HTTP metric red. They run in a matrix job of their own, `runtime-features`, with the same three legs, required by the CI gate and limited by path to the agent packages, the `agents` and `agent-adapters` areas of `relkit` and the compiler's agent code. `measure-core-and-promote-realtime` adds its realtime and Postgres suites to the same job; whichever change lands first creates it. With the suites of both changes, a leg stays under eight minutes; the measured time is recorded, and a leg that exceeds it is split by feature.

### D5: Protocol version 1 is the stable interface

- Version 1 is the interface as it is after D6 and D7. A change that an adapter written for version 1 cannot run under is version 2, and RelKit serves both for the deprecation window.
- Adding an optional field, an optional frame field or a new error code is not a new version.
- The stream version and the state schema version stay separate. The requirement states what already happens to a stored run of an older state version: it is readable and cannot be continued.

### D6: The public surface is reviewed before the tags are removed

`evidence/report.md` lists every export of the three surfaces with one verdict:

- **Application API**: a guide or the API reference describes it. It stays.
- **Adapter API**: an adapter package needs it. It stays in `relkit/agent-adapters`.
- **Server API**: only the generated server imports it. It stays in `./runtime`, and leaves `.` if it is there.
- **Internal**: only the package's own files or RelKit's packages import it. It leaves the public entries.

Candidates for the last two verdicts in `@relkit/langchain`'s main entry: `assertAgentDescriptor`, `copyAgentLimits`, `runGraphNodeHandlerEffect`, `assertGraphNodeDestinations`, `GraphInvocationIdentityLive`, `assertPersistenceProtocol`, `releaseAgentPersistence`, and the re-exports of `relkit/agents/*`.

Two dependencies on upstream are outside the type checker today:

- `createDeepAgent({...} as never)`: the call is typed against upstream's own parameter type, or a type test asserts at the lower bound and at the newest version that the options RelKit passes are accepted.
- `value.lg_name === "Command"`: replaced by upstream's public check if one exists; otherwise covered by a test that builds a real `Command` at the lower bound and at the newest version.

### D7: The server sends the events the conformance suite tests

The server's encoding and `agUiEvents` are two mappings today. One is removed: the generated server maps an adapter's frames through the function the conformance suite tests, or the suite is changed to drive the server's encoder. The first is preferred, because `agUiEvents` is the documented export. The baseline also establishes whether a LangChain agent served by the generated server runs through the shared loop (`createAgentAdapterRuntime`) or through a native path of its own; "both adapters behave the same by construction" holds only for runs that go through the loop.

### D8: The AI SDK adapter reaches the same bar

The interface is credible as stable because two different SDKs implement it. For the AI SDK adapter to be Core:

- **Server path.** The agent tests through the generated server (run, stream, approval, resume after a restart, stop) run with `aiSdk()` as well as `langchain()`.
- **Text streaming.** A turn streams text as the model produces it. A conformance case that both adapters pass proves it, so the behaviour is part of the interface and not of one adapter.
- **State.** `invokeAgentFunction` keeps threads in memory for one invocation. The server path uses the application's `agent-state` profile; the test in the first bullet proves it.
- **Guide.** A page that shows an agent with `aiSdk()`, a model profile and a tool with approval.

The owner decided that the adapter moves in this change. The delta of `agent-adapters` is written for that.

### D9: An application installs only the adapter it uses

The check requires the package of each adapter the agents name, and `@relkit/langchain` only for a graph workflow or an agent that names no adapter. This is done whether or not the AI SDK adapter moves to Core, because the adapter is published and selectable either way. A test is written first: an application whose agents all use `aiSdk()`, without `@relkit/langchain` installed, passes `relkit check`, builds and starts.

### D10: Agent state on Redis is measured before the freeze

Agent state on Redis is one value per profile. Its cost grows with the number of threads and their history, and concurrent runs contend for the same key. Before agents are Core on that provider:

- A load test with two instances measures the time and the failure rate of a state update at a stated number of threads, messages per thread and concurrent runs. The measurement runs at several levels first; the owner sets the figure Core promises from the results.
- If the layout cannot meet it, the layout changes to one key per thread before the tags are removed. A stored layout that changes after Core needs a migration; before Core it needs a note in the changelog.
- The store is shared with realtime. `measure-core-and-promote-realtime` measures the realtime side with the same harness; the two results are decided together.

### D11: Limits stay limits, and the guides state them

- Agents on Cloudflare Workers: `relkit check` keeps reporting `RELKIT_WORKERS_PROVIDER_UNSUPPORTED` for the `agent-state` profile. Tier 1 is Bun and Node.
- The Redis memory store: the graph guide keeps the statement that `RedisStore` does not satisfy `defineMemoryDb`'s types with the tested versions. Core covers the drivers the guide lists as supported.
- RelKit never calls `.setup()` on a saver or store and never runs its migrations.
- A resumed node starts from its beginning.

### D12: The tier requirement stops listing Labs features

Same decision as D12 of `measure-core-and-promote-realtime`: both changes replace the scenario of `release-stability` that names Labs features with one that points at the maturity table, and both give the same text. The two changes can be archived in either order. `apps/docs/browser/labs.spec.ts` expects a row named "Agent adapters (LangChain and DeepAgents)" while the table says "(LangChain, DeepAgents and AI SDK)"; this change corrects it. No workflow runs that test, so it is run on the development machine.

## Risks

- **An untested upstream version breaks an application.** The warning of D2 says so before it runs, D3 finds the break within a day, and the range allows excluding one version.
- **The newest set already fails.** Task 1.5 finds out before anything is promised. If it fails, the ranges end at the tested versions until the adapter is fixed.
- **The review in D6 removes an export an application uses.** The surfaces are Labs, so it is allowed; the changeset names each removal and its replacement.
- **CI gets slower.** D4 sets the limit for both changes together.
- **Text streaming for the AI SDK grows the change.** It is the largest piece of new code here. If it cannot be finished with the rest, the owner decides whether the adapter waits in Labs.
- **The Redis layout has to change.** D10 makes that a decision before the freeze, not a discovery after it.

## Decisions by the owner (2026-11-29)

1. **The AI SDK adapter moves to Core in this change, and streams text.** A turn sends text as the model produces it; section 6 of the tasks is not optional.
2. **Adapters from other packages are not loaded.** The adapters page says that only `@relkit/*` adapter packages are loaded. Loading others needs its own proposal.
3. **An untested upstream version inside the range is accepted with a warning,** as D2 describes.
4. **Agent state on Redis is measured first.** The figure and the layout are decided from the results, together with realtime's (D10).

## Open questions

1. **The load Core promises for agent state on Redis.** Decided after task 5.1 has produced the measurements. Decided by the lead under the owner's delegation, 2026-12-01: 200 state updates per second over two instances on one Redis 7, from 50 runs at once (4 updates per second each on average), across 500 threads of 50 messages, with the 95th percentile of an update within 50 ms and under 0.1 % failing. It is half the highest level that met realtime's rule after the layout changed to one key per thread (task 5.2); the previous layout met no level. See "Decisions made in phase 5" and `evidence/agent-state-load.md`.
2. **The ranges themselves.** Task 1.5 runs the newest upstream set once. If it fails, the ranges end at the tested versions until the adapter is fixed, and the owner is told before any range is published. Decided by the lead under the owner's delegation, 2026-11-30, to revisit: offered as proposed; the newest upstream set (langchain 1.6.8, @langchain/core 1.5.1, langgraph 1.7.5, deepagents 1.17.1, ai 7.0.184, langsmith 0.14.0) passed build, tsc, langchain 217/217, ai-sdk 10/10 and runtime-rpc agent 7/7.

## Decisions made in phase 2 (supported upstream range)

Decided by the lead under the owner's delegation, 2026-12-01:

1. **The first "tested through" values come from task 1.5.** The scheduled job has not run yet; task 1.5 ran the same suites (both adapter packages with their conformance cases) with the newest set and passed. So `testedThrough` is `langchain` 1.6.8, `@langchain/core` 1.5.1, `@langchain/langgraph` 1.7.5, `deepagents` 1.17.1, `langsmith` 0.14.0 and `ai` 7.0.184. The local run of the scheduled job's steps on 2026-12-01 also passed with `ai` 7.0.186 and `langsmith` 0.14.1; moving the values to those is left to the first scheduled pass, as D2 says.
2. **The checkpointer and store drivers get ranges, not a check.** They become optional peers of `@relkit/langchain` with ranges in `catalogs.peer`, and their development pins move to the default catalog so the scheduled job varies them. `relkit check` does not read their versions and they carry no `testedThrough`, because an application selects its driver in code, not through a capability.
3. **The docs and created projects install the development pin.** An installation snippet for a requirement with a tested part uses the default-catalog pin, not the range, so a reader installs what every pull request tests and sees no warning.
4. **`relkit build` prints its warnings.** It printed none on success in human output; it now prints them above the "Built" line, as `relkit check` does. This also shows the existing local durable-provider warnings.
5. **The scheduled job copies the chosen pins with `release:sync`** after installing, because the creator's and the CLI's build catalogs are compared at build time.
6. **The creation certification digest is updated by hand.** The default catalog gained `ai` and the four drivers, which changes `packageCatalogDigest`; the certified minimal template installs none of them, so the digest is updated as in rel-kit/relkit#212, and the release branch certifies again.

## Decisions made in phase 3 (Tier 1 runtime tests)

Decided by the lead under the owner's delegation, 2026-12-01:

1. **"Through the generated server" means through `relkit/runtime-hono`.** The runtime-RPC agent suites start the server with `createApp` from `relkit/runtime-hono`, the runtime the generated server mounts, and call it over HTTP and WebSocket. No suite builds a server with the CLI for this phase; the commerce example and a created project are proved in 9.3.
2. **The graph runtime-RPC suites run with the agent suites.** D4's table names `agent-*` and `deepagent-resume-rpc`; the job also runs `graph-*` (`graph-resume-restart`, `graph-resume-rpc`, `graph-failure-*`), because `graph-resume-restart` is the suite that resumes a stored run on a recreated runtime on every leg, which 3.4 requires.
3. **Every Vitest agent suite runs on all three legs.** On the Bun leg through `bun x --bun vitest`, including the 79 files of `@relkit/langchain`; all of them pass there, so none is limited to Node.
4. **The `bun:test` restart suite runs on the Bun leg only.** `tests/restart/agent-graph-restart.test.ts` drives competing worker processes that run on Node through `tsx`, so it also exercises Node. The other `bun:test` agent files of the baseline (`@relkit/testing` compatibility, `tests/agents`, `tests/integration/agents`, the compiler and generator tests) stay in the commands that run them today; D4 does not place them in this job.
5. **The CI proof on this branch comes from a dispatched run.** `checks.yml` runs on pull requests, on pushes to `main` and on dispatch. The branch has no pull request, so its runs are started with `gh workflow run checks.yml --ref feat/promote-agent-adapters`. The path filter of `runtime-features-changes` applies only to pull requests and is checked by `actionlint` and the local runs; on a dispatch the job always runs.

## Decisions made in phase 4 (the interface)

Decided by the lead under the owner's delegation, 2026-12-01:

1. **Every export that 4.1 marks Server API or Internal leaves its public entry** (`evidence/report.md`, section 4.1). `@relkit/langchain` keeps 67 of 304 exports in `.`: the adapter value, model profiles, native option types, graph and persistence authoring, `GraphInterruptedError` and the direct invocation API (`invokeAgent`, `createAgentRuntime`). Its `./runtime` keeps the five values the generated server and the conformance suite use, and the option types of `invokeAgentFunction`. The re-exports of `relkit/agents/*` leave, because `relkit/agents` exports every one of them. `isAgentRuntimeAdapter` and `agentRuntimeReference` leave `relkit/agent-adapters`. `createGeneratedAgentFunction` leaves both adapters' `./runtime`.
2. **No migration rule for the removed exports.** The entries are Labs, every removed name has a replacement in `relkit/agents` or in the adapter's own entry, and the changeset of 9.1 lists each one; a `relkit migrate` rule is not written for an import that changes only its module. Labs surfaces carry no compatibility promise (`versioning.mdx`), so the 9.1 changeset describes the removal without the `Breaking:` prefix that `scripts/breaking-migrations.ts` ties to a migration rule.
3. **One mapping: adapter frames become journal frames, and one encoder turns journal frames into AG-UI events (4.3).** The server's encoder (`agUiFrames`) moved into `relkit/agent-adapters` beside `agUiEvents`, which now maps an adapter frame to the journal frames the server stores for it and encodes them with that encoder; the server's `RUN_STARTED` goes through it too. Where the two disagreed, the server's events win, because they are what a client receives: an approval is one `relkit.approval` event per approval, a failed tool sends its outcome in the `relkit.tool` event, a stopped run ends with `RUN_ERROR` code `cancelled`, and a run error keeps the adapter's code and message. The journal's terminal frame gained the optional fields `output`, `code`, `message` and `approvals`; the server sets none of them today, so its stream is unchanged.
4. **The `createDeepAgent` calls are typed against upstream, with three named conversions (4.4).** Removing the casts showed three options where DeepAgents' declarations are narrower than what it accepts: `model` (`BaseLanguageModel` declared, any `LanguageModelLike` passed on to `createAgent`), `tools` (structured tools declared; `exactOptionalPropertyTypes` rejects LangChain's `DynamicTool`) and `backend` (RelKit's authoring type is `object`, so declaring an agent does not need DeepAgents' types). Each goes through a function in `deep-agent-params.ts` that states the reason; every other option is checked against `CreateDeepAgentParams`. The forced type-check and the suites ran at the lower bound and at the newest version in the range.
5. **The check derives adapter packages from the evaluated agents (4.7).** The source preflight no longer adds `@relkit/langchain` for every agent: the file that selects an adapter imports its package. After evaluation, the check adds `@relkit/<integrationId>` of each agent's runtime, and `@relkit/langchain` for a graph workflow, when no source imports it.
6. **The generated server imports `createGeneratedAgentFunction` from `relkit/agents`.** It read it from the first adapter's `./runtime`, which the review of 4.1 removed; the start of a built server found it, and a test now checks every member the generated server reads from an adapter module.
7. **The shared AG-UI mapping stays in `relkit/agent-adapters` and does not import `@ag-ui/core`.** Moving the server's encoder there (decision 3) made every agent load `@ag-ui/core`, an optional peer of `relkit` that only the AG-UI transport (`relkit/runtime-hono/ag-ui`) needs, and a fresh installation of the agent template failed `relkit check` with `Cannot find module '@ag-ui/core'` (CI run 46541350678). By D6 `agUiEvents` is the documented mapping of the adapter interface, so it stays where adapters import it; and since an AG-UI event type is a string, the encoder writes the strings instead of `relkit` declaring a required dependency every application would install. `agent-protocol-event-types.test.ts` keeps each string equal to a value of `EventType`, and `tests/unit/agent-entry-optional-peers.test.ts` fails when `relkit/agents` or `relkit/agent-adapters` loads any optional peer.
8. **The installation inspection is interruptible and names a stalled call; the hang's mechanism is not proven.** Two local `test:installations` runs on 2026-12-01 stopped in the same step, `verifyWorkflowClosure` (the providers journey after its nine setup configurations, and the orders journey after its backend build), and waited until killed: 17 and 19 minutes. That step reads the installed `node_modules` through `inspectInstallation`, whose only native calls are `realpath`, `readFile`, `readdir` with file types and `lstat` from `node:fs/promises`, each awaited alone through `inspectionNative`, which wrapped it in `Effect.uninterruptible`. In the first hang (pid 15237) `lsof` showed no child process and only the log, a kqueue and the two sockets of the in-process package registry; `sample` showed the main thread idle in `kevent64` and every Bun pool thread parked, so no file operation was in progress and a promise was left unsettled. The run's 20-minute `Effect.timeout` did not fire, because the step was uninterruptible. Reproduction: the plain `fs/promises` walk of the hung providers tree (122,741 calls a round, 3 rounds), the real `inspectInstallation` alone (6 rounds), with in-process servers and child processes (40 rounds), and on the journey's own path, `ScaffoldProcess` running the app's `check` and `typecheck` before each inspection (15 rounds with the new code, 25 with the old), never stalled. So the stall needs a full journey; which promise was lost could not be named from a stripped Bun build. Decided: `inspectionNative` is no longer uninterruptible, so a caller's timeout ends it; the inspection's filesystem calls log the call and path when pending past 10 s and fail, naming them, past 120 s (`FILESYSTEM_STEP_LIMITS`; `tests/unit/consumer-inspection-step.test.ts` failed against the old code, whose timeout hung, and passes); and the journeys exit 1 after 22 minutes (`apps/docs/scripts/process-deadline.ts`). With these, four full local runs passed in 4 to 5 minutes with no slow call, against two of two hangs before, and CI run 46550443860 passed. A future stall now fails within two minutes and names its call and path, which is what identifies the lost promise.

## Decisions made in phase 5 (agent state on Redis)

Decided by the lead under the owner's delegation, 2026-12-01:

1. **The rule is realtime's.** The figure is the highest measured level whose p95 stays within 50 ms with under 0.1 % of updates failing, halved for margin (design decision 6 of `measure-core-and-promote-realtime`), so the two promises on one Redis are read the same way. One update is one streamed event appended to a running agent's journal, the write a model turn makes most often; each run writes its updates in order, as the content sink does.
2. **The one-value layout is not accepted.** It met no level: 10 updates per second on 10 threads had a p95 of 49.8 ms, 16 concurrent runs failed 31.5 % of updates at 50 per second and 100 runs (the application's limit) 92 %. A promise below that would exclude what `activeRunsPerApplication` allows, so the layout changed before the freeze, as D10 requires.
3. **One key per thread, with the operations shared.** The Redis store gives each provider call a partial state (the thread and receipts the request names, and the counts its checks read) and commits only the entries it changed, if what it read is unchanged. The four checks that counted over every thread call `aggregates.ts`, which adds what a partial state reports for threads it did not load; the local store keeps scanning. A count with a limit the request carries is checked in the commit script ("stored count plus this update's increase within the limit"), so concurrent admissions retry only when they would together exceed it; comparing the exact count made admissions retry against every run that started or finished.
4. **The state-size limit counts stored threads on Redis.** Receipts expire with their window (`PXAT`), and a running total that included them would keep counts of receipts Redis has dropped. The limit is a guard of 1 GiB, threads hold nearly all of it, and the check is not compared in the commit (every append changes the bytes, so comparing them would make every admission retry against every running agent).
5. **State of the previous layout is moved, not dropped.** D10 asks only for a changelog note before Core. Agent threads are what users see, so the first instance that starts moves a version-1 value to version 2 with its epoch, under a lock, and deletes it; the changeset tells operators to stop old instances first, since they would keep writing the old value.
6. **The figure is stated per run as well as in total, and long threads are named.** An update rewrites its thread, journal included, so one run writes about 25 to 50 updates per second and a thread of 1 000 messages has a p95 of 78 ms. The guide says both rather than promising a level the measurement did not reach.

## Decisions made in phase 6 (AI SDK adapter)

Decided by the lead under the owner's delegation, 2026-12-01:

1. **"Resume after a restart" for an AI SDK agent means the thread continues.** An AI SDK agent has no checkpointer, and its RelKit tools ask for approval inside the run through the run's approval handler, as a LangChain agent's RelKit tools do. So, like those, a run that waits for an approval does not survive a server restart; what survives is the thread. Each run of an `aiSdk()` agent on the server rebuilds its conversation from the messages the server loads from the application's `agent-state` profile (the trigger's `messages`), which replaces the per-invocation `Map` as D8 requires. A durable waiting state for AI SDK approvals would make its approvals differ from LangChain's RelKit tools (a `resume` request instead of an `approve` control), so it is not added; the guide states the limit.
2. **Approvals wait inside the tool call.** On the server, `invokeAgentFunction` wraps the tool bridge so a call that needs approval journals `approval-required`, awaits the run's approval handler (ended by the run's signal), journals `running` or `denied` and calls the bridge again with the decision. The run streams through `execution.stream` from start to end; `execution.resume` is used only by callers that hold no handler. Without a handler the run still ends with `RELKIT_AGENT_RUN_PENDING`.
3. **The server path writes frames to the content sink as LangChain's native path does.** Text frames become `emitMessage` updates of one assistant message per model turn (`streaming`, then `complete`), tool frames become `emitTool` states (`input-ready`, `approval-required`, `running`/`denied`, `succeeded`/`failed`/`denied`), and the validated output goes to `emitOutput` and `finishOutput`. A stored thread rebuilt from history has no system message; the shared loop now puts the agent's instructions first when a stored thread lacks them.
4. **A streamed turn is part of protocol version 1.** `AgentLoopOptions.turn` may return an async iterable of `AgentModelTurnPart` (`text` deltas and finished `tool-call`s) instead of a finished turn, and a `text` frame gains the optional `phase` (`start`, `delta`, `end`). D5 allows an optional frame field, and the return type only widens, so an adapter written for version 1 runs unchanged. `adapterProtocolFrames` opens a text message on `start` (or a frame without `phase`), sends each non-empty delta, and closes it on `end` (or a frame without `phase`), so `agUiEvents` stays a stateless per-frame mapping. Both first-party turns stream: the AI SDK's with `streamText`, LangChain's with the model's `stream` (falling back to `invoke`).
5. **The 6.2 case scripts the pieces.** `AgentConformanceTurn` gains `textDeltas`; the case `text-streaming` requires the deltas as separate text frames in order and one AG-UI text message for them. LangChain's conformance model became a small scripted chat model (`tests/conformance/scripted-model.ts`), because `FakeToolCallingModel` cannot stream text; the other cases pass unchanged with it.
6. **The resume admission loads LangChain only for LangChain.** In protocol version 1 only LangChain agents and graph workflows suspend a run with a waiting state. The admission now loads `@relkit/langchain/continuation-validation` only for a graph workflow or an agent whose adapter is LangChain or unnamed, and refuses a waiting thread of any other adapter with the existing typed validation failure without loading it. Before, LangChain's native-agent validator judged such a reply, and without LangChain installed the import failed.
7. **An AI SDK application binds model profiles with `aiSdkModel`.** The only profile provider was `langchainModel` in `@relkit/langchain`, whose IDs (`openai:gpt-5`) the AI SDK's default provider does not resolve; an AI SDK application would have had to install LangChain to bind a profile, against D9. `@relkit/ai-sdk` now exports `aiSdkModel({ model })` (capability `model`, adapter `ai-sdk-model`), whose registry returns the bound ID for the AI SDK's global provider (`globalThis.AI_SDK_DEFAULT_PROVIDER`, or the AI Gateway's `provider/model` IDs), with `profile:name` overriding the name and keeping the provider.
8. **Steering is not applied by the AI SDK adapter.** The server accepts a `steer` control for any agent that lists it; the shared loop has no step between turns where an adapter adds a message, so the AI SDK adapter does not drain the steering buffer. The guide says so. Adding it is a loop change for both adapters and is left out of this phase.

## Decisions made in phase 7 (documentation)

Decided under the owner's delegation, 2026-12-01:

1. **The DeepAgents guide is its own page, `modules/ai/deepagents`, with an example under `apps/docs/examples/agents/deepagents/`.** The LangChain page keeps a short section that points to it. The example uses only public entries: `invokeAgent` and `GraphInterruptedError` from `@relkit/langchain`, `createTestModel` from `@relkit/langchain/testing`, and `createTestBucketFake` from `@relkit/testing`. Its test is in the docs `test` script. The page is Labs like the others and is listed in the maturity table, so phase 8 changes eight Labs pages, not seven.
2. **The interrupt is on `task`, so one approval shows it.** The guide's agent waits before it delegates; the agent then writes a skill and a memory file to the bucket without waiting. Interrupting `write_file` would have needed one approval per file.
3. **The guide states how DeepAgents loads skills and memory, as run.** With `deepagents` 1.13.3 the memory middleware reads its files once per thread (`memoryContents` in the checkpoint) and the skills middleware reads skills until a thread has found one. The bucket backend gives each agent and thread a private prefix (`createThreadBucketBackend`), and no public API writes into it. So, on a bucket, a thread's skills and memory files are only those it wrote, and a memory file written after the first run reaches the model through `read_file`, not its instructions. The first version of the test expected the memory file in the third run's instructions and failed with `(No memory loaded)`; the test now reads it back with `read_file`. The guide says to use a native backend (`FilesystemBackend`) for files every thread shares. Seeding a thread's prefix, or a backend shared across threads, is not added in this change.
4. **The adapters page states the Core promise before the move.** It lists the surfaces of D1, the supported range and "tested through" of each SDK from the adapter packages' metadata, the two version diagnostics, the daily job, the `@relkit` scope rule, the Workers limit and the D11 persistence limits. The sentence "Both are Labs until the adapter interface is declared stable" stays for phase 8, which removes the tags.
5. **The Workers limit is stated where a reader chooses.** On the adapters page ("Where agents run"), the DeepAgents page (persistence), and the Redis agent-state section of `threads-recovery`. The Cloudflare deployment page already lists agent state as refused on Workers.

## Decisions made in phase 8 (the move to Core)

Decided under the owner's delegation, 2026-12-01:

1. **Eight pages lose `labs: true`, not six.** `readLabsRoutes` in `scripts/maturity.ts` found eight pages of the two rows: five guides (`modules/ai/adapters`, `native-runtime`, `deepagents`, `ai-sdk`, `graphs-persistence`) and three generated API pages (`api/agent-adapters`, `api/integrations/langchain`, `api/integrations/ai-sdk`). The guides' frontmatter was edited; the API pages were regenerated, because `generate-api.ts` writes the flag from the package's tier. The task's "six" predates the AI SDK guide (phase 6) and the DeepAgents guide (phase 7).
2. **Both rows move above the Labs rows, after Realtime, with a note each.** The agent adapters row states protocol version 1, Bun and Node, each SDK within the range its package declares, and agent state refused on Workers (D2, D5, D11). The graph workflows row states the checkpoint and memory drivers the guide lists as supported (D11). The provider contract note now says the agent adapter contract is Core with the agent adapters.
3. **`relkit.labs` is removed from `packages/relkit/package.json`, not left as an empty list.** `agent-adapters` was its last area; `readPackageTiers` and `generate-api.ts` both treat a missing list as no Labs area.
4. **218 `@experimental` tags are removed from 63 files** (`relkit/agent-adapters`, `@relkit/langchain` with its `./testing` entry, `@relkit/ai-sdk`). Ten exports carried only a bare `/** @experimental */`; each now has a one-line description instead of an empty comment (`runtimeIntegration` of both adapters, both model registrations, and the six agent types in `define-agent.types.ts`).
5. **The text that called the adapters Labs changes with them.** The adapters page says both adapters are Core, the interface is stable at protocol version 1 and each supports a range of SDK versions; the `@relkit/ai-sdk` README loses its Labs notice (the `@relkit/langchain` README had none); the roadmap's Agents row is Core.
6. **The tests check the move, not only the table.** `tests/unit/maturity.test.ts` drops the two rows from the Labs list and adds a test that both rows are Core, that the three packages declare Core, and that no `modules/ai` page sets `labs: true`. `apps/docs/browser/labs.spec.ts` no longer expects the stale row name in the Labs table: it expects both rows in the Core table and checks that the five guides show no Labs badge on the page or in the sidebar.
7. **The `create-relkit` integration catalog follows the manifests.** Its `package.json` lists each integration with the tier its package declares; `bun run release:sync` writes it, and the build fails when it is stale. The first CI run of phase 8 failed for that reason, and the synced catalog now lists `langchain` and `ai-sdk` as `core`.

## Decisions made in phase 9 (proof and archive)

Decided under the owner's delegation, 2026-12-01:

1. **The proof runs on plain copies installed from packed tarballs.** A created agent project (`create-relkit --template agent`) and a copy of `examples/commerce` install every RelKit package from `bun pm pack` tarballs of this branch, with `overrides` so each resolves to the tarball, and pin one upstream set: the lower bound, or the newest version in each range as `scripts/upstream-agents.ts select --set newest` chose it on 2026-12-01 (`langchain` 1.6.8, `@langchain/core` 1.5.1, `@langchain/langgraph` 1.7.5, `deepagents` 1.17.1, `langsmith` 0.14.1, `@langchain/langgraph-checkpoint-postgres` 1.1.4). Each project then checks, builds with `relkit build --runtime bun|node`, starts the built server in production mode, and a harness drives the public RPC: three agents run until they wait, the server is stopped and started again, each waiting revision is loaded unchanged, resumed and finishes (`evidence/proof.md`).
2. **"Wait for an approval and resume after a restart" needs a durable checkpointer and a native interrupt.** Both projects ship with `MemorySaver`, and an approval of a RelKit tool waits inside its run (phase 6, decision 1), so neither survives a restart as shipped. The copies use `@langchain/langgraph-checkpoint-postgres` (a supported driver; RelKit never calls `.setup()`, so the proof calls it), and each kind waits on a native interrupt: the agent with LangChain's `humanInTheLoopMiddleware`, the graph with `interrupt()`, the DeepAgents agent with `interruptOn`. In commerce these are its own three agents (`order-support`, `order-review`, `order-deep`) with `interruptOn: { task: true }` and the middleware added in the copy; the created project gets three small agents beside the template's. The example and the template keep `MemorySaver`, which their comments already call a development driver.
3. **The commerce copy points its two AWS-deployed resources at local services.** Its production start needs bindings for the `receipts` bucket and the `timeline` cache that only a Pulumi deployment provides; the copy binds them to the local MinIO and Redis. Its Inngest worker registers with a self-hosted Inngest server. None of this touches agents.
4. **`respond` is a native decision (defect found by the proof).** With `langchain` 1.6.8 an agent using `humanInTheLoopMiddleware({ interruptOn: { tool: true } })` failed on the server with "Graph interruption has no pending requests": 1.6 adds `respond` to the allowed decisions of `true`, and RelKit's request check rejected the request. The check, the response schema and the resume validation now accept `{ type: "respond", message }` when a request allows it; a request at the lower bound never lists it. `interruptOn` of a DeepAgents agent keeps refusing an explicit `respond`, because `deepagents` at the lower bound does not support it. The scheduled job had passed with the newest set because no suite used `interruptOn: true` with LangChain's middleware; `native-agent-interruption-effect.test.ts` now covers the request shape.
5. **The native thread is scoped (defect found by the proof, present on `main`).** The generated server passed the client's public thread ID to the adapter, which used it as the LangGraph `thread_id` and as the DeepAgents bucket prefix. Two owners using the same thread ID shared one LangGraph thread (a second visitor's run continued the first visitor's conversation; reproduced on the created project), and so did two agents sharing a checkpointer, or two applications sharing a database. The server now passes `relkit-thread:<sha256>` of the application, environment, state profile, provider epoch, agent, owner scope and public thread ID (`agentNativeThreadId`). The epoch is included so that state reset by a new epoch does not resurrect an old checkpoint. The public thread, its journal and history are unchanged; native state stored before the upgrade is not read again, which the changeset states. Direct `invokeAgent` callers keep choosing their own thread IDs.
6. **The commerce comment states the bucket limit instead of seeding.** `order-deep.agent.ts` said to seed the skills and memory paths in the workspace bucket; a bucket backend gives each agent and thread a private prefix nothing outside writes (phase 7, decision 3), so the comment now says so and points shared guidance to a native backend. Seeding a prefix is not added.
7. **A DeepAgents agent with a bucket backend resumes on the server (defect found by the proof, present on `main`).** The commerce `order-deep` agent waited and then failed every resume with `RELKIT_INPUT_VALIDATION`: for an agent with a RelKit bucket backend the generated server registers an engine target to declare the bucket dependency, and gave it the agent's input schema, so the engine validated the resume reply as a new input. The created project's DeepAgents agent has no bucket backend, has no target, and passed. The target now takes a pass-through input schema: the adapter validates a new run's input and the resume admission validates a reply. `tests/agents/adapter-selection.test.ts` runs the generated registration code and fails on the old schema.
8. **`test:runtime-rpc` runs the Bun twins with Bun.** The root script gave Vitest the three `realtime-*.bun.test.ts` files that import `bun:test`, so it failed on `main` since rel-kit/relkit#207. 9.2 requires the command to pass, so it now excludes `*.bun.test.ts` from Vitest and runs them with `bun test`, which is what the `runtime-features` job does.
9. **Two local-provider limits are recorded, not fixed.** The local agent-state provider rewrites one JSON file per transaction and a caller waits 5 s for its lock, so after about 2.7 MB of proof threads every request timed out (`Local state lock timed out.`), and a server stopped during a write leaves its temporary file and lock. Commerce, on Redis, is unaffected. The production server also prints nothing for a failed run. Both are outside the adapters and are listed as follow-ups in `evidence/proof.md`.
10. **The proof harness confines its input instead of being excluded from CodeQL.** CodeQL flagged the archived harness (local input reaching `fetch`, `@relkit/client` and file paths). Excluding `openspec/` from scanning would also hide future code there, so the harness takes its base URL from a fixed list of loopback origins, keeps paths inside the working directory and reads its repository inputs from copies next to it. The command line and results are unchanged.
