---
"@relkit/redis": minor
"relkit": patch
---

The Redis agent-state provider stores each thread under a key of its own, with idempotency receipts, per-principal thread sets, admission counts and a change stream per thread under their own keys (layout version 2, `AGENT_STATE_LAYOUT_VERSION`). An update reads and writes only the thread and receipts it names, so its cost no longer grows with every thread of the profile, runs on different threads never retry against each other, and receipts expire with their window instead of accumulating. The application's and each principal's run, thread and control limits are counted across instances as before; the application's state-size limit counts the stored threads, not the receipts that expire.

Upgrading: state written by the previous layout (one JSON value under `relkit:agent-state:<profile>`) is moved to the new layout, with its epoch, by the first instance that starts; the other instances wait for it, and the old value is deleted. Stop instances of the previous version before starting the new one, because an old instance would keep writing the old value. The package-internal `createRedisAgentStore` is removed.

`relkit/providers-local` exports what a store with one key per thread needs to share the agent-state operations: `agentScopeKey`, `agentThreadStorageKey`, `agentOperationStorageKey`, `threadActiveRuns`, `threadPendingControls`, `AGENT_STATE_UNLOADED` and the `AgentStateUnloaded` and `LocalAgentThread` types.

The measured load is stated in the threads and recovery guide.
