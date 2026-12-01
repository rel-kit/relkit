---
"@relkit/ai-sdk": minor
---

An `aiSdk()` agent streams its text as the model produces it: each model turn is one `streamText` call, and each piece of text reaches an AG-UI client as its own `TEXT_MESSAGE_CONTENT` event.

On the generated server the adapter uses the run's content sink and history: text, tool states and the output are journaled while the run produces them, a tool that needs approval waits for the client's `approve` control inside the run and then runs once, a `stop` control ends the run, and each run continues its thread from the messages the server loaded from the application's `agent-state` profile, so a thread continues after a restart.

`aiSdkModel({ model })` binds a model profile in `relkit.config.ts` to a model ID that the AI SDK resolves with its global provider, such as `openai/gpt-5` for the AI Gateway, so an application whose agents all use `aiSdk()` binds models without installing `@relkit/langchain`. The runtime entry exports `createAiSdkModelRegistry` and registers the `model` capability as `ai-sdk-model`.
