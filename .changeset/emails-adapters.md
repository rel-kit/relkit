---
"@relkit/resend": minor
"@relkit/ses": minor
"@relkit/usesend": minor
"@relkit/testing": minor
"@relkit/cli": minor
"relkit": minor
---

Added (Labs): `@relkit/resend`, `@relkit/usesend` and `@relkit/ses` email adapters. `resend()` reads `RESEND_API_KEY`; `usesend()` reads `USESEND_API_KEY` and, for a self-hosted instance, `USESEND_URL` or the `url` option. `resend()` and `usesend()` take `apiKey` as a secret binding, `from` as the entry's default sender and `timeout`, and declares scheduling, `update`, `cancel`, `get`, idempotency keys and batches of up to 100. useSend has no field for tags, so the adapter drops them. `@relkit/ses` sends through Amazon SES API v2 with requests it signs itself (Signature Version 4, no AWS SDK). `ses()` reads `SES_REGION`, `SES_ACCESS_KEY_ID` and `SES_SECRET_ACCESS_KEY`, never the AWS credential chain; it takes `region`, `credentials` as secret bindings with an optional `sessionToken`, `from`, `timeout` and `configurationSet`, and a send can name its own configuration set under `provider`. It declares no operation beyond `send`. `@relkit/testing/emails-conformance` checks an email adapter against the contract, and `app.emails.sent()` lists what a test application sent, with no network request. `relkit dev --send-emails` sends through the email entry, and `relkit start` fails provider startup when an email entry's variable is missing. Without the flag, `relkit dev` keeps emails in the local outbox and does not require the entry's variables. The server fails at startup with `RELKIT_EMAIL_ENGINE_MISSING` when `react`, `react-dom` or `react-email` is not installed.
