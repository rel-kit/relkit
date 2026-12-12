---
"@relkit/cli": minor
"relkit": minor
---

Added (Labs): `context.emails.<name>` in functions, tasks and jobs, declared under `dependencies.emails`. `render(input)` returns the subject, HTML and text; `send` validates, renders, resolves the sender (`from` on the call, then the descriptor, then the adapter, then `EMAIL_FROM`) and hands the adapter a finished message; `sendBatch`, `get`, `update` and `cancel` exist when the selected entry's adapter declares them, and the types name the entry, the adapter and the capability when it does not. Provider failures map to the declared errors `emailSendFailed` and `emailOperationFailed`, each call times out after 30 seconds and RelKit does not retry. `relkit/emails` re-exports the React Email components without loading React until a template renders; `react`, `react-dom` and `react-email` are optional peer dependencies. `relkit dev` stores every email in the local outbox under `.relkit/state/emails` unless it runs with `--send-emails`. `relkit check` and `relkit build` fail with `RELKIT_EMAIL_ENGINE_MISSING` when an email exists and the engine is not installed.
