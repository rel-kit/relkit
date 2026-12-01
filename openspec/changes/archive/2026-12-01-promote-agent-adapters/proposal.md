# Move agent adapters, graph workflows and DeepAgents to Core

## Why

Agent declarations and tools are Core. What runs them is Labs: the adapter interface (`relkit/agent-adapters`), the LangChain adapter with graph workflows and DeepAgents (`@relkit/langchain`), and the AI SDK adapter (`@relkit/ai-sdk`). The specification says they stay Labs "until the adapter interface is declared stable". An application that uses an agent therefore depends on an API that can change in any release. Declaring the interface stable takes more than removing the tags, because four things are not in place.

- **CI runs none of the agent suites.** The 79 test files of `@relkit/langchain`, the two of `@relkit/ai-sdk`, the agent tests of `relkit`, and the agent tests under `tests/runtime-rpc`, `tests/restart` and `tests/integration` run only on a developer's machine, through `bun run verify`. Core requires tests on Bun, Node 22 and Node 24.
- **Each adapter supports exactly one upstream version.** `supportedRange` is `1.5.10` for `langchain`, `1.4.14` for `@langchain/langgraph`, `1.2.9` for `@langchain/core`, `1.13.3` for `deepagents`, `0.10.8` for `langsmith` and `7.0.153` for `ai`. `relkit check`, `relkit build` and the server at start fail on any other version with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED`. `docs/dependencies.md` says how Effect, Hono and Better Auth are updated and does not mention these packages, and routine dependency updates are manual. A stability promise that holds for one exact upstream version ends with the first upstream fix an application needs.
- **Upstream has moved, and nobody has run the newer versions.** The newest releases are `langchain` 1.6.8, `@langchain/langgraph` 1.7.5 and `deepagents` 1.17.1, and each of the newest LangChain packages requires `langsmith` 0.11 or later. Whether RelKit's adapters work with them is unknown.
- **The interface that is tested is not the one a client receives.** The conformance suite checks `agUiEvents`, and nothing else calls it; the generated server encodes its stream separately. `relkit check` also requires `@relkit/langchain` for every application with an agent, including one that uses only the AI SDK adapter.
- **Agent state on Redis is one value per profile.** Every update rewrites the state of all threads and retries for five seconds when another run changed it. No figure says how many threads or concurrent runs that holds.
- **The public surface was not chosen.** The main entry of `@relkit/langchain` exports helpers that only RelKit's generated server calls, beside the APIs an application uses. Two places depend on upstream details that types do not check: the call to `createDeepAgent` is cast to `never`, and a LangGraph command is recognised by its `lg_name` field.
- **The AI SDK adapter is thinner than the LangChain adapter.** It passes the seven shared conformance cases with a mock model. It has no test through the generated server, calls `generateText` once per turn, so text does not arrive token by token, and has no guide. DeepAgents has no guide of its own either.

## What Changes

- **The adapter interface is declared stable at protocol version 1.** The specification says what the version covers and what a change to it means for an adapter and for stored runs.
- **The newest upstream versions are run once before anything is promised.** The result decides whether the ranges below can be offered.
- **Each adapter supports a range of upstream versions and says which part of it is tested.** The range runs from the lowest tested version to the next upstream major. A version above the highest tested one is accepted with a warning. A scheduled job tests the lowest and the newest version and opens an issue on failure. The dependency policy says when each value moves.
- **The server sends the events the conformance suite tests.** One mapping from an adapter's frames to AG-UI events serves both.
- **Agent state on Redis is measured on two instances before the freeze.** If it does not hold the load the lead sets, the stored layout changes to one key per thread before the tags are removed.
- **The agent suites run in CI on Bun, Node 22 and Node 24.** The shared conformance suite, the adapter packages' own suites and the agent tests through the generated server.
- **The public surface is reviewed before the tags are removed.** Exports only RelKit's own packages use leave the public entries. The two untyped dependencies on upstream are typed or covered by a test at both ends of the range.
- **The AI SDK adapter reaches the same bar.** Tests through the generated server, text that streams as the model produces it, and a guide.
- **An application installs only the adapter it uses.** An application whose agents all use `aiSdk()` checks and builds without `@relkit/langchain`.
- **Guides.** One for DeepAgents and one for the AI SDK adapter. The six Labs pages lose their badge.
- **The move.** `relkit/agent-adapters`, `@relkit/langchain` and `@relkit/ai-sdk` become Core, with graph workflows and DeepAgents.

No public API of a Core package changes. Exports of the three Labs surfaces that the review marks internal are removed; the changeset lists each one. The supported upstream ranges widen, so an application that passes `relkit check` today still passes.

## Capabilities

### Modified Capabilities

- `agent-adapters`: the interface and both adapters are Core; the protocol version, the supported upstream range, the tests on Tier 1 runtimes and the install boundary become requirements; the requirement that graph workflows are Labs is removed.
- `release-stability`: the bar for moving a feature to Core is part of the tier requirement, and the published table is the source of each feature's tier.
- `workspace-foundation`: the dependency policy covers the upstream packages of the agent adapters.

## Impact

- Packages: `relkit` (the `agent-adapters` area, its tags, the `relkit.labs` list), `@relkit/langchain`, `@relkit/ai-sdk`, `@relkit/testing` (the agent conformance suite), `@relkit/cli` (the dependency check and its new warning), `@relkit/redis` (the agent state store, if the measurement requires a new layout), `create-relkit` and the agent template (the versions they install).
- CI: the runtime matrix in `checks.yml` and a new scheduled workflow for the newest upstream versions.
- Root catalog: the peer ranges of the upstream packages.
- Documentation: `docs/dependencies.md`, the adapters, native runtime and graph guides, two new guides, the generated API pages and the maturity tables.
- Tests that state today's tiers: `tests/unit/maturity.test.ts` and `apps/docs/browser/labs.spec.ts`.
