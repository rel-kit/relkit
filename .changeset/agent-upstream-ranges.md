---
"@relkit/langchain": minor
"@relkit/ai-sdk": minor
"relkit": minor
"@relkit/cli": minor
---

The agent adapters accept a range of each upstream package instead of one exact version, and say which part of it is tested:

| Package                | Range              | Tested through |
| ---------------------- | ------------------ | -------------- |
| `langchain`            | `>=1.5.10 <2.0.0`  | `1.6.8`        |
| `@langchain/core`      | `>=1.2.9 <2.0.0`   | `1.5.1`        |
| `@langchain/langgraph` | `>=1.4.14 <2.0.0`  | `1.7.5`        |
| `deepagents`           | `>=1.13.3 <2.0.0`  | `1.17.1`       |
| `langsmith`            | `>=0.10.8 <1.0.0`  | `0.14.0`       |
| `ai`                   | `>=7.0.153 <8.0.0` | `7.0.184`      |

`relkit check`, `relkit build` and the server at start accept every version in the range. A version newer than the tested one is accepted with the new warning `RELKIT_DEPENDENCY_VERSION_UNTESTED`, which names the package, the installed version and the highest tested one. A version outside the range still fails with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED`. An application that passes `relkit check` today still passes.

`@relkit/langchain` declares the LangGraph checkpointer drivers as optional peers with the ranges `>=1.0.4 <2.0.0` (SQLite), `>=1.0.5 <2.0.0` (Postgres), `>=1.4.1 <2.0.0` (MongoDB) and `>=1.0.11 <2.0.0` (Redis). An integration's dependency metadata may carry `testedThrough` beside `supportedRange`.
