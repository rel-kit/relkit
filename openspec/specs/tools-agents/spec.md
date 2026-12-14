## Purpose

Defines function-backed tool exposure and bounded, validated agent execution using logical model profiles and deterministic testing rather than vendor-specific application code.

## Requirements

### Requirement: Tools are constrained function views

A tool SHALL target one function, inherit that function's input, output, and declared errors, and add description, side-effect classification, approval policy, optional timeout, optional `onBefore` and `onAfter` hooks, and its own optional or inferred identity; it SHALL NOT duplicate the target handler.

#### Scenario: Tool contract is compiled

- **WHEN** a tool references a valid function
- **THEN** its graph/API schema matches the target contracts and its invocation path resolves to that function

#### Scenario: Function creates a tool view

- **WHEN** `getOrder.asTool({ description, sideEffect, approval, onBefore, onAfter })` is exported or included in an agent
- **THEN** the resulting hooks belong to the tool view and the target function's own hooks still run through its pipeline

#### Scenario: Zero-argument tool view is created

- **WHEN** `asTool()` uses complete function tool metadata
- **THEN** it creates the tool view without copying the function's lifecycle hooks

### Requirement: Validated and allowlisted tool calls

Agent execution SHALL validate requested tool identity and JSON arguments, reject undeclared tools, apply the tool's timeout, and invoke the target through the common engine with source `tool`.

#### Scenario: Model requests unknown tool

- **WHEN** a model turn names a tool outside the agent's declared tool set
- **THEN** the runtime rejects the call without invoking any function

#### Scenario: Model supplies invalid arguments

- **WHEN** tool-call JSON violates the inherited function input schema
- **THEN** the runtime returns a safe tool error to the agent loop and records no target invocation

### Requirement: Enforced side-effect approval

Tool side effects SHALL be classified as none, read, write, or external, and approval policy SHALL be enforced as never, on-write, or always before tool hooks or target invocation from either an agent or direct `tool.invoke` call.

#### Scenario: Required approval is denied

- **WHEN** a write or external tool requires approval and the approval response is denied
- **THEN** neither tool hook nor target function is invoked and the caller receives a bounded denial result

#### Scenario: Required approval has no resolver

- **WHEN** a standalone tool invocation requires approval but no approval resolver is active
- **THEN** invocation fails closed before any hook or target function runs

### Requirement: Tool lifecycle hooks wrap target execution

Optional tool hooks SHALL transform typed target values without receiving an HTTP request and SHALL run in approval, before, target, after order.

#### Scenario: Tool succeeds

- **WHEN** an approved tool has both lifecycle hooks
- **THEN** its validated input passes through tool `onBefore`, the target function pipeline, and tool `onAfter`, with each transformed value validated against the inherited schema

#### Scenario: Tool target fails

- **WHEN** tool `onBefore` or the target function fails
- **THEN** tool `onAfter` does not run

### Requirement: Generated agent functions use the common engine

The compiler SHALL create a marked generated function identity for each agent, and all agent invocation, tool calls, cancellation, errors, and telemetry SHALL pass through the same function engine and parent/child trace model.

#### Scenario: Agent invokes a tool

- **WHEN** an agent model turn requests an allowed valid tool
- **THEN** the trace contains the generated agent function, model turn, tool call, and target function as correlated parent/child operations

### Requirement: Bounded validated agent loop

The agent runtime SHALL enforce maximum steps, maximum tool calls, total timeout, cancellation, bounded model response size, secret redaction, allowed tools, approval policy, and final output schema validation.

#### Scenario: Step limit is reached

- **WHEN** a model continues requesting turns after the declared maximum
- **THEN** execution stops with a safe limit failure and performs no further model or tool call

#### Scenario: Final output is invalid

- **WHEN** a model returns a final value outside the agent output schema
- **THEN** the invocation fails validation rather than returning untyped model data

### Requirement: Prompt and result privacy defaults

Prompt and model response content SHALL NOT be stored by default; development capture SHALL require explicit configuration and SHALL apply redaction and bounds before any in-memory, disk, terminal, API, SSE, or inspector sink.

#### Scenario: Default agent invocation is inspected

- **WHEN** an agent completes under default observability settings
- **THEN** metadata and spans are available but raw instructions, prompt content, model response, and secrets are absent

### Requirement: Deterministic fake model provider

The explicitly selected agent testing provider SHALL use supported native LangChain model interfaces to script model turns, tool calls, middleware state updates, interruptions, and final outputs without network access or dependence on model prose.

#### Scenario: Scripted agent test runs

- **WHEN** a test scripts a valid native tool call followed by a final output
- **THEN** the target runs once and deterministic native and RELKIT results, state, events, and traces can be compared

#### Scenario: General testing is installed

- **WHEN** a consumer uses only the general harness
- **THEN** it does not install the native model stack, while explicit agent-testing fixtures retain deterministic native model evidence

### Requirement: Tools are directly invokable through their runtime

A tool descriptor SHALL expose typed `invoke(input, options?)` that applies inherited schemas, timeout, side-effect metadata, approval policy, source attribution, and common-engine target execution.

#### Scenario: Read-only tool is invoked standalone

- **WHEN** a read-only tool with `approval: "never"` receives valid input through `invoke`
- **THEN** its target function runs once through the common engine with source `tool` and returns the validated output

#### Scenario: Tool input is invalid

- **WHEN** a direct tool invocation receives input outside its inherited function schema
- **THEN** validation rejects it before approval or target execution

### Requirement: Model integrations use provider profiles

Models SHALL be named entries of `providers`; agent model selectors SHALL choose an entry while credentials, runtime instances, and provider internals remain outside descriptors and browser artifacts.

#### Scenario: Agent omits a model profile

- **WHEN** exactly one model profile exists or one is keyed `default`
- **THEN** runtime resolves and lazily activates that native model profile

#### Scenario: Multiple model profiles are ambiguous

- **WHEN** an agent omits selection and no default resolves among multiple profiles
- **THEN** compilation fails before any model integration is activated

### Requirement: Model fakes are explicit

Deterministic scripted model providers SHALL be supplied as named test replacements and SHALL NOT be selected because runtime is in a test environment.

#### Scenario: Agent test supplies a scripted profile

- **WHEN** `createTestApplication` replaces the selected model profile
- **THEN** the agent runs deterministically without network or real credentials

### Requirement: Real agent model and tool spans

Agents, model turns, tool callbacks, parallel tool calls and approvals SHALL use the shared span lifecycle rather than synthetic summary spans. Actual callbacks SHALL execute with their corresponding span active, with manual trace API available to tool handlers.

#### Scenario: Parallel tools log

- **WHEN** two model-selected tools execute concurrently and one fails
- **THEN** each tool's logs and operations have its own active span, the failure is identifiable, and the parallel relationship is preserved

### Requirement: Middleware state is explicitly exposed

Agent declarations SHALL allow selected native state fields to be exposed through a typed allowlist, and SHALL keep unselected native state private by default.

#### Scenario: Todo state is selected

- **WHEN** an agent selects the middleware-contributed `todos` field for its client
- **THEN** the generated client receives validated todo updates while other native state remains absent

### Requirement: One agent API supports DeepAgents capabilities

The same agent declaration SHALL support subagents, model inheritance, skills, memory files, checkpointers, stores, and compatible filesystem backends by selecting supported native DeepAgents execution when those capabilities are present.

#### Scenario: Parent delegates to a subagent

- **WHEN** an agent declares a subagent and delegates work
- **THEN** child execution is correlated under the supplied root thread with isolated native scope and aggregate limits

#### Scenario: Ordinary agent has no DeepAgents feature

- **WHEN** an agent selects no DeepAgents-only capability
- **THEN** DeepAgents is neither required nor loaded

### Requirement: Optional native packages fail explicitly

LangChain/LangGraph/LangSmith execution requirements, DeepAgents, model drivers, stores, checkpointers and backends SHALL be owned by selected capabilities. Missing or incompatible selected requirements SHALL fail before readiness using shared dependency diagnostics; installed-module failures SHALL retain original causes.

#### Scenario: Deep capability package is missing

- **WHEN** an application declares a DeepAgents-only capability without the required package
- **THEN** activation fails before execution and identifies the missing dependency

### Requirement: Agent state contracts do not install execution

Shared state contracts SHALL remain below native execution implementations. Redis cache/realtime and generic local cache/bucket/jobs SHALL register only selected capabilities and SHALL NOT require agent SDKs. Selected agents SHALL preserve streaming, tools, persistence, state identity, interruption/resume, durable versions, retries and cancellation.

#### Scenario: Cache-only consumer runs

- **WHEN** packed Redis-cache-only and generic local-provider fixtures run without LangChain, LangGraph, LangSmith or DeepAgents
- **THEN** their selected resources work without attempting agent registration

#### Scenario: Explicit agent resumes persisted work

- **WHEN** an interrupted selected native agent restarts against its supported existing state
- **THEN** thread/state identity, durable version routing, limits, tool execution and cancellation semantics remain unchanged

### Requirement: A tool names its function

`defineTool` SHALL accept `target` as a function's name and SHALL produce the same tool as `asTool` on
that function with the same options. Its `id` SHALL be optional, like every descriptor's. `asTool` and an
imported function as `target` SHALL keep working with a deprecation warning.

#### Scenario: A tool by name

- **WHEN** `tools/lookup-order.tool.ts` exports `lookupOrder = defineTool({ target: "orders.getOrder",
description, sideEffect: "read", approval: "never" })`
- **THEN** the tool is named `orders.lookupOrder`, and its schemas, errors and invocation target are
  those of `orders.getOrder`

#### Scenario: A name that is not a function

- **WHEN** `target` holds a task's name
- **THEN** type-checking reports one error on the name

### Requirement: An agent names its tools

`defineAgent` SHALL accept `tools` as a list of tool names. A list of imported tools SHALL keep working
with a deprecation warning.

#### Scenario: Tools by name

- **WHEN** an agent declares `tools: ["orders.lookupOrder", "orders.cancelOrder"]`
- **THEN** it has the same tools, allowlist and approval rules as with the two tools imported

#### Scenario: An unknown tool

- **WHEN** `tools` holds a name no tool has
- **THEN** type-checking reports one error on that name

### Requirement: An agent names its model entry with `connection`

`defineAgent` SHALL accept `connection`, a bare entry name of `providers.ai`, under the one selection
rule, and beside it an optional `model`: a model name that replaces the one the entry binds, on the
entry's provider. A string `model` without `connection` SHALL keep its earlier meaning, an entry or
`entry:model`, and SHALL be reported as `RELKIT_DEPRECATED_AGENT_MODEL`. `state` SHALL keep naming the
agent's `cache` entry.

#### Scenario: An agent names its entry

- **WHEN** `providers.ai` has `smart` and `fast`, and an agent declares `connection: "smart"` and
  `state: "agents"`
- **THEN** the agent runs on the model `smart` binds and keeps its threads in the `cache` entry `agents`

#### Scenario: A model override

- **WHEN** `smart` is `aiSdkModel({ model: "openai/gpt-5" })` and an agent declares
  `connection: "smart", model: "gpt-5-mini"`
- **THEN** the agent runs `openai/gpt-5-mini` on that entry

#### Scenario: The earlier option

- **WHEN** an agent keeps `model: "default"` or `model: "default:gpt-5-mini"`, without `connection`
- **THEN** it runs on the same entry and model as before and `relkit check` reports a deprecation that
  names `connection`

#### Scenario: An entry and a model in one string

- **WHEN** an agent declares `connection: "smart:gpt-5-mini"`
- **THEN** type-checking reports one error on that string

#### Scenario: A model object

- **WHEN** an agent of `@relkit/langchain` is given a model object in `model`
- **THEN** it runs as before and nothing is reported

#### Scenario: An entry that is not a model

- **WHEN** `connection` holds the key of a `providers.email` entry
- **THEN** type-checking reports one error on that string
