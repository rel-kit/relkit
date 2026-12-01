---
"relkit": minor
"@relkit/langchain": minor
"@relkit/ai-sdk": minor
"create-relkit": minor
---

Agent adapters and graph workflows are Core. `relkit/agent-adapters`, `@relkit/langchain` (with graph workflows and DeepAgents) and `@relkit/ai-sdk` follow semantic versioning: the adapter interface is stable at protocol version 1, and each adapter supports a range of upstream SDK versions (`langchain >=1.5.10 <2.0.0`, `@langchain/core >=1.2.9 <2.0.0`, `@langchain/langgraph >=1.4.14 <2.0.0`, `deepagents >=1.13.3 <2.0.0`, `langsmith >=0.10.8 <1.0.0`, `ai >=7.0.153 <8.0.0`), with the tested part stated in the package metadata and on the adapters page. Their `@experimental` tags are removed, `relkit.labs` no longer lists the `agent-adapters` area, and the guides lose their Labs badge. A change to protocol version 1 that an adapter written for it cannot run under is version 2, which RelKit serves beside version 1 for the deprecation window. Agent state remains refused on Cloudflare Workers.

`create-relkit`'s integration catalog lists `langchain` and `ai-sdk` as Core.
