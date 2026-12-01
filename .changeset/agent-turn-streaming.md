---
"relkit": minor
"@relkit/langchain": patch
"@relkit/testing": minor
---

An agent adapter's model turn can stream. The `turn` passed to `createAgentAdapterRuntime` may return an async iterable of `AgentModelTurnPart` values, `{ kind: "text", delta }` and `{ kind: "tool-call", call }`, instead of a finished turn; the shared loop then emits each piece of text as a `text` frame with the new optional `phase` field (`start`, `delta`, `end`), and `agUiEvents` maps one streamed message to one `TEXT_MESSAGE_START`, a `TEXT_MESSAGE_CONTENT` per piece and one `TEXT_MESSAGE_END`. A turn that returns a finished turn behaves as before, and a stored thread without a system message gets the agent's instructions first. This stays protocol version 1: the field is optional and the return type only widens.

The LangChain adapter's runtime half (`langchainAgentRuntime`) streams its model with `stream` when the model supports it.

The agent conformance suite of `@relkit/testing` has an eighth case, `text-streaming`: a scripted turn's `textDeltas` must reach the stream as separate text frames in order and map to one AG-UI text message. `AgentConformanceTurn` gains the optional `textDeltas`; a scripted model that streams sends each piece as its own chunk.
