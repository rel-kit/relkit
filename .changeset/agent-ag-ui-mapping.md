---
"relkit": minor
---

One mapping turns an adapter's frames into the AG-UI events a client receives. `agUiEvents` in `relkit/agent-adapters` maps an adapter frame to the journal frames the generated server stores and encodes them with the server's own encoder, so the conformance suite tests the events the server sends. Where they differed, `agUiEvents` now matches the server: an approval is one `relkit.approval` event per approval, a failed tool sends its outcome in the `relkit.tool` event, a stopped run ends with `RUN_ERROR` code `cancelled`, and a run error keeps the adapter's code and message. The journal's terminal frame gains the optional `output`, `code`, `message` and `approvals` fields. The mapping does not load `@ag-ui/core`.
