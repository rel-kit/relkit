---
"relkit": minor
"@relkit/cli": minor
---

`relkit/agents/adapter` holds the agent integration APIs that sixteen per-file paths, such as `relkit/agents/approval` and `relkit/agents/agent-telemetry`, exported. Those paths are deprecated: each re-exports the same values from the adapter and works until RelKit 2.0, and `relkit check` reports an import of one as `RELKIT_DEPRECATED_AGENT_SUBPATHS`. An application imports each name from `relkit/agents` when it exports it, else from the adapter; rule `agents-adapter-import` points every import at the adapter. Ten paths that nothing imports are deprecated too and keep working, with no replacement: `relkit/agents/capture`, `relkit/agents/state-control-requests.types`, `relkit/agents/state-provider.types`, `relkit/agents/state-receipts.types`, `relkit/agents/state-thread-requests.types`, `relkit/agents/thread-transition`, `relkit/config/resolution`, `relkit/functions/descriptor-factory`, `relkit/observability/local` and `relkit/observability/local/queue`. [Migration](https://relkit.dev/guides/upgrade/relkit-1-3#agents-adapter-import)
