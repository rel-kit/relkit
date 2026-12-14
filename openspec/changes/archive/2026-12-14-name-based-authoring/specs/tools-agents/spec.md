# Spec Delta

## ADDED Requirements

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
