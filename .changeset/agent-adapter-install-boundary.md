---
"@relkit/cli": minor
"@relkit/langchain": patch
---

An application installs only the adapter its agents use. `relkit check` and `relkit build` no longer require `@relkit/langchain` for every application with an agent: after evaluating the agents they require `@relkit/<adapter>` for each agent's runtime and `@relkit/langchain` for a graph workflow, so an application whose agents all use `aiSdk()` checks and builds without LangChain. `relkit build` prints its warnings above the "Built" line, as `relkit check` does.

The LangChain adapter's calls to `createDeepAgent` are type-checked against DeepAgents' own parameters, and a tool's LangGraph `Command` result is recognised with `@langchain/langgraph`'s `isCommand` rather than by its `lg_name` field.
