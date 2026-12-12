# Adapter sheet: Postmark

Status: prepared, not built. Build it from this sheet and `templates/email-provider-starter`, following
the guide "Author an email adapter". When the adapter ships, delete this sheet: its facts move into the
adapter's tests and its documentation page.

## Names

| Item                     | Value                                                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Package                  | `@relkit/postmark`                                                                                                 |
| Factory                  | `postmark()`                                                                                                       |
| Adapter id               | `postmark`                                                                                                         |
| Variables                | `POSTMARK_SERVER_TOKEN` (secret)                                                                                   |
| Option for each variable | `serverToken`, a secret environment binding: `postmark({ serverToken: env.secret("NEWS_POSTMARK_SERVER_TOKEN") })` |
| Other options            | `from`, `timeout`, `messageStream`                                                                                 |
| `provider` extras        | `{ messageStream?: string }`, sent as `MessageStream`                                                              |

Sample: `postmark({ messageStream: "outbound" }); // POSTMARK_SERVER_TOKEN`

## Endpoint and authentication

- `POST https://api.postmarkapp.com/email`, JSON.
- Header `X-Postmark-Server-Token: <token>`, plus `Accept: application/json`.
- The token `POSTMARK_API_TEST` validates a request without delivering it, so a check by hand needs no
  account.

## Fields of send

| RelKit field      | Postmark field                                                                |
| ----------------- | ----------------------------------------------------------------------------- |
| `from`            | `From`                                                                        |
| `to`, `cc`, `bcc` | `To`, `Cc`, `Bcc`, each a comma-separated string                              |
| `replyTo`         | `ReplyTo`                                                                     |
| `subject`         | `Subject`                                                                     |
| HTML, text        | `HtmlBody`, `TextBody`                                                        |
| `headers`         | `Headers`, a list of `{ Name, Value }`                                        |
| `tags`            | `Metadata`, an object                                                         |
| `attachments`     | `Attachments`, each `{ Name, Content, ContentType }` with `Content` in Base64 |
| `idempotencyKey`  | none                                                                          |
| `scheduledAt`     | none                                                                          |
| Id returned       | `MessageID`                                                                   |

## Capabilities

| Capability    | Declared                                           | Endpoint                                                  |
| ------------- | -------------------------------------------------- | --------------------------------------------------------- |
| `schedule`    | no                                                 | no page shows a schedule field                            |
| `update`      | no                                                 | none                                                      |
| `cancel`      | no                                                 | none                                                      |
| `status`      | yes                                                | `GET /messages/outbound/{id}/details`                     |
| `batch`       | `{ max: 500, attachments: true, schedule: false }` | `POST /email/batch`                                       |
| `idempotency` | no                                                 | Postmark's support article says it has no idempotency key |

Status mapping for `get`: `Status` is `Queued`, `Processed` or `Sent`; `MessageEvents[].Type` adds
`Delivered`, `Bounced`, `Transient`, `Opened`, `LinkClicked` and `SubscriptionChanged`. Map `Queued` and
`Processed` to `queued`, `Sent` to `sent`, a `Delivered`, `Opened` or `LinkClicked` event to `delivered`, a
`Bounced` event to `bounced`, and anything else to `unknown`. Keep Postmark's word in `providerStatus`.

## Limits

- 50 recipients in all across `To`, `Cc` and `Bcc`; each address at most 254 characters.
- 10 MB per message, counted after Base64.
- `Metadata`: at most 10 fields, key up to 20 characters, value up to 80; keys that differ only in case are
  refused.
- Batch: up to 500 messages and 50 MB per call.
- `Subject` up to 2000 characters, `From` up to 255.

## Known traps

- The batch call answers with a success status even when single messages fail. Read each item's `ErrorCode`
  and return `{ error }` for that item.
- `Tag` (one string) exists beside `Metadata`; map RelKit's `tags` to `Metadata` only.
- Outbound details expire after the retention period (45 days by default, 7 to 365), so `get` on an old id
  is a 404, which maps to `emailOperationFailed`.
- The Bulk API (`POST /email/bulk`) sends one message to many recipients. It is not a batch of different
  messages and does not back `sendBatch`.

## Sources

All read on 12 December 2026.

- Email API: https://postmarkapp.com/developer/api/email-api
- Messages API: https://postmarkapp.com/developer/api/messages-api
- Send guide: https://postmarkapp.com/developer/user-guide/send-email-with-api
- Metadata FAQ: https://postmarkapp.com/support/article/1125-custom-metadata-faq
- Idempotency: https://postmarkapp.com/support/article/what-is-an-idempotency-key
- Bulk API: https://postmarkapp.com/developer/api/bulk-email
- Test token: https://postmarkapp.com/developer/api/overview

## Acceptance checks

- The email conformance suite (`@relkit/testing/emails-conformance`) passes, with the capabilities above.
- A stub test covers each field of the table above and each declared operation, including a batch item that
  fails inside a success answer.
- No provider SDK is a dependency: the package depends on `relkit` alone.
- Startup under `relkit start` names `POSTMARK_SERVER_TOKEN` when it is missing.
- `serverToken` takes an environment binding, so two entries of `postmark()` can be configured.
- The adapter has its row in the CLI's table of email providers, a documentation page with a capability
  table, a Labs entry in the maturity table, and a changeset.
