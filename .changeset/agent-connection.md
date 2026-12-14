---
"relkit": minor
"@relkit/cli": minor
"@relkit/ai-sdk": minor
"@relkit/langchain": minor
---

`defineAgent` names its `providers.ai` entry with `connection`, a bare entry name. `model` beside it is a model name that replaces the one the entry binds, on the entry's provider: `connection: "smart", model: "gpt-5-mini"`. A string `model` without `connection` still works and `relkit check` reports it as `RELKIT_DEPRECATED_AGENT_MODEL`. A model object given to `langchain({ model })` or `aiSdk({ model })` is unchanged; `connection` beside one is a type error. Rule `agent-connection` rewrites the string. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#agent-connection) `DefineAgentOptions` is now a type alias instead of an interface: an interface can no longer extend it or merge fields into it; write `type X = DefineAgentOptions<…> & { … }` instead.
