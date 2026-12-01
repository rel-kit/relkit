---
"@relkit/langchain": patch
---

A native human-in-the-loop request that offers the `respond` decision is recognised. `langchain` 1.6 offers `respond` (a message sent to the model as the tool's result) for `interruptOn: { tool: true }`; RelKit did not recognise such a request, so a LangChain agent using `humanInTheLoopMiddleware` failed with "Graph interruption has no pending requests" instead of waiting. The waiting request's response schema now accepts `{ type: "respond", message }` when the request allows it, and a resume validates it. `interruptOn` of a DeepAgents agent still accepts only `approve`, `edit` and `reject`, which every version in the supported range supports.
