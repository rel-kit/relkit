# agent-adapters Specification

## Purpose
Defines how RelKit agents run through interchangeable execution adapters while RelKit owns the agent
definition, tools, access rules, state, approvals, streaming and observability.

## Requirements

### Requirement: Portable agent definition

`defineAgent` from `relkit` SHALL declare an agent's ID, input and output schemas, model profile,
instructions, RelKit tools, limits and client policy, plus a `runtime` adapter that executes it.

#### Scenario: Adapter swap

- **WHEN** an agent that uses no adapter-specific options changes its `runtime` from the LangChain
  adapter to the AI SDK adapter
- **THEN** it passes the same agent conformance tests without other edits

### Requirement: Adapter-specific options

Each adapter SHALL accept SDK-specific extras, such as native middleware or native tools, through its
own options, and an agent that uses them SHALL be tied to that adapter.

#### Scenario: LangChain middleware

- **WHEN** an agent passes LangChain middleware through `langchain({ middleware })`
- **THEN** the middleware runs, and selecting another adapter for that agent fails at check time

### Requirement: RelKit-owned agent behavior

Tool execution through the common engine, access rules, durable threads, approvals, AG-UI streaming,
MCP exposure and traces SHALL behave the same under every adapter.

#### Scenario: Approval under each adapter

- **WHEN** a tool that requires approval is called under either first-party adapter
- **THEN** the run pauses for approval and resumes the same way

### Requirement: Model profiles

Agents SHALL reference model profiles bound in `relkit.config.ts`, and adapters SHALL resolve the
model from that profile.

#### Scenario: Profile is rebound

- **WHEN** the `default` model profile is bound to a different model
- **THEN** agents that use it run on the new model without code changes

### Requirement: First-party adapters

RelKit SHALL ship a LangChain adapter and a Vercel AI SDK adapter, both passing one shared
conformance suite. The adapter interface and both adapters SHALL be Core.

#### Scenario: Shared conformance

- **WHEN** the agent conformance suite runs
- **THEN** both first-party adapters pass every case

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** the `agent-adapters` area of `relkit`, `@relkit/langchain` and `@relkit/ai-sdk` are Core,
  none of their source files carries `@experimental`, and their docs pages carry no Labs badge

### Requirement: The adapter interface is stable at protocol version 1

The adapter interface SHALL carry a protocol version, and version 1 SHALL be the interface that
`relkit/agent-adapters` exports. A change under which an adapter written for version 1 cannot run
SHALL be a new protocol version, and RelKit SHALL keep serving version 1 for the deprecation window.
Adding an optional field or a new error code SHALL NOT be a new version. An adapter value or a
package registration with a version RelKit does not serve SHALL be refused before any agent runs.

#### Scenario: A package registers another version

- **WHEN** an application uses an adapter package that registers `agent-execution` with a protocol
  version RelKit does not serve
- **THEN** `relkit check` fails with `RELKIT_RUNTIME_INTEGRATION_IDENTITY_INVALID` and names the
  package, the capability and the version

#### Scenario: An optional field is added

- **WHEN** a RelKit release adds an optional field to a frame or a request of the interface
- **THEN** an adapter built against the earlier release still passes the conformance suite

### Requirement: A client receives the events the conformance suite tests

The generated server and the conformance suite SHALL use one mapping from an adapter's stream frames
to AG-UI events.

#### Scenario: An adapter emits a tool call

- **WHEN** an adapter emits a tool call frame during a run served by the generated server
- **THEN** the client receives the same AG-UI events, in the same order, that the conformance suite
  asserts for that frame

### Requirement: Each adapter supports a tested range of upstream versions

Each adapter SHALL declare, for every upstream package it needs, a range that starts at the lowest
version it is tested with and ends before the next upstream major, and the highest version it has
been tested with. `relkit check`, `relkit build` and the server at start SHALL accept every version
in the range, SHALL warn for a version above the highest tested one, and SHALL fail with
`RELKIT_DEPENDENCY_VERSION_UNSUPPORTED` outside the range.

#### Scenario: An application takes a tested upstream release

- **WHEN** an application installs a release of `langchain` between the lowest and the highest tested
  version
- **THEN** `relkit check`, `relkit build` and the server at start accept it without a warning

#### Scenario: An application takes an untested upstream release

- **WHEN** an application installs a release inside the range that is newer than the highest tested
  version
- **THEN** `relkit check` passes with a warning that names the package, the installed version and
  the highest tested version

#### Scenario: Upstream packages require each other

- **WHEN** an application installs a `langchain` release inside the range together with the
  `langsmith` version that release requires
- **THEN** the dependency check accepts both

#### Scenario: An application installs the next major

- **WHEN** an application installs an upstream major the range does not include
- **THEN** `relkit check` fails with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED`, names the package, the
  range and the installed version, and prints the command that installs a supported version

#### Scenario: A new agent project

- **WHEN** `create-relkit` creates a project from the agent template
- **THEN** it installs a tested version of each upstream package, and the project passes
  `relkit check` without a warning

### Requirement: Both ends of the upstream range are tested

Every pull request SHALL run the agent suites with the versions the workspace pins. A scheduled job
SHALL run the conformance suite and the adapter suites with the lowest version and with the newest
release inside each range, and SHALL open or update an issue that names the package and the version
when one fails. The scheduled job SHALL NOT fail a pull request.

#### Scenario: An upstream release breaks an adapter

- **WHEN** an upstream package publishes a release inside the range under which an adapter suite
  fails
- **THEN** the next scheduled run opens or updates an issue that names the package and the version

### Requirement: Agents are tested on every Tier 1 runtime

The agent conformance suite SHALL pass for both adapters on Bun, Node 22 and Node 24 in CI. An agent
served by the generated server SHALL run, stream, wait for an approval, stop and resume after a
restart on each of the three, and CI SHALL prove it on every pull request that changes agent code.

#### Scenario: A pull request changes the shared loop

- **WHEN** a pull request changes `relkit/agent-adapters`
- **THEN** the conformance suite and the generated-server agent tests run on Bun, Node 22 and Node 24
  before it can merge

### Requirement: Graph workflows and DeepAgents are Core

Graph workflows and the DeepAgents capabilities of an agent SHALL be Core through the LangChain
adapter. Each SHALL have a guide built from an example that runs without a model provider. The
persistence drivers the graph guide lists as supported SHALL be the ones Core covers, and the guide
SHALL state each driver that is not.

#### Scenario: A developer opens the DeepAgents guide

- **WHEN** a developer opens the DeepAgents guide
- **THEN** it shows subagents, skills, memory, a filesystem backend and an interrupt in an example
  the docs tests run, and it carries no Labs badge

### Requirement: An application installs only the adapter it uses

`relkit check`, `relkit build` and the generated server SHALL require the package of each adapter an
application's agents name, and SHALL require `@relkit/langchain` only for a graph workflow or an
agent that names no adapter.

#### Scenario: Every agent uses the AI SDK adapter

- **WHEN** every agent of an application uses `aiSdk()` and `@relkit/langchain` is not installed
- **THEN** the application passes `relkit check`, builds and starts

### Requirement: A stored run of an older state version stays readable

A run stored under an earlier agent state schema version SHALL be readable through the client and the
Inspector, and an attempt to continue it SHALL fail with `AGENT_RUN_READ_ONLY`.

#### Scenario: A thread from an earlier release

- **WHEN** an application upgrades RelKit and a client continues a thread stored by the earlier state
  version
- **THEN** the thread's messages can be read and the continuation fails with `AGENT_RUN_READ_ONLY`

### Requirement: Agent state on a shared provider holds a stated load

The agent guides SHALL state, for each provider shared between instances, the number of threads and
concurrent runs it was measured with on two instances. At that load, an update of one thread's
state SHALL NOT fail because another thread's state changed.

#### Scenario: Concurrent runs on two instances

- **WHEN** two instances on one Redis run agents on different threads at the stated load
- **THEN** every state update succeeds, and the measured time of an update is the one the guide
  states

### Requirement: The limits of where agents run are reported and documented

`relkit check` SHALL report `RELKIT_WORKERS_PROVIDER_UNSUPPORTED` for an application with agents that
targets Cloudflare Workers, and the adapters page SHALL state that limit, the supported upstream
ranges and that adapter packages are loaded from the `@relkit` scope.

#### Scenario: Agents on Workers

- **WHEN** an application with an agent has a Wrangler configuration
- **THEN** `relkit check` fails with `RELKIT_WORKERS_PROVIDER_UNSUPPORTED` and names the
  `agent-state` profile
