# Adapter sheet: Brevo

Status: prepared, not built. Build it from this sheet and `templates/email-provider-starter`, following
the guide "Author an email adapter". When the adapter ships, delete this sheet: its facts move into the
adapter's tests and its documentation page.

## Names

| Item                     | Value                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| Package                  | `@relkit/brevo`                                                                               |
| Factory                  | `brevo()`                                                                                     |
| Adapter id               | `brevo`                                                                                       |
| Variables                | `BREVO_API_KEY` (secret)                                                                      |
| Option for each variable | `apiKey`, a secret environment binding: `brevo({ apiKey: env.secret("NEWS_BREVO_API_KEY") })` |
| Other options            | `from`, `timeout`                                                                             |
| `provider` extras        | none in the first version                                                                     |

## Endpoint and authentication

- `POST https://api.brevo.com/v3/smtp/email`, JSON.
- Header `api-key: <key>`.

## Fields of send

| RelKit field      | Brevo field                                                     |
| ----------------- | --------------------------------------------------------------- |
| `from`            | `sender`, an object `{ email, name }`                           |
| `to`, `cc`, `bcc` | `to`, `cc`, `bcc`, lists of `{ email, name }`                   |
| `replyTo`         | `replyTo`, one `{ email, name }`                                |
| `subject`         | `subject`                                                       |
| HTML, text        | `htmlContent`, `textContent`                                    |
| `headers`         | `headers`, an object                                            |
| `tags`            | `tags`, a list of strings: each pair is sent as `key:value`     |
| `attachments`     | `attachment`, each `{ content, name }` with `content` in Base64 |
| `idempotencyKey`  | `idempotencyKey` inside the body's `headers` object, a UUID     |
| `scheduledAt`     | `scheduledAt`, ISO 8601 in UTC                                  |
| Id returned       | `messageId`, with its angle brackets                            |

## Capabilities

| Capability    | Declared                                             | Endpoint                                                                                                               |
| ------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `schedule`    | yes, up to 72 hours ahead                            | `scheduledAt` on `POST /v3/smtp/email`                                                                                 |
| `update`      | no                                                   | none                                                                                                                   |
| `cancel`      | yes                                                  | `DELETE /v3/smtp/email/{messageId}`, with the id's angle brackets                                                      |
| `status`      | yes                                                  | scheduled: `GET /v3/smtp/emailStatus/{id}`; sent: `GET /v3/smtp/emails?messageId=…`, then `GET /v3/smtp/emails/{uuid}` |
| `batch`       | `{ max: 1000, attachments: false, schedule: false }` | `messageVersions` on `POST /v3/smtp/email`                                                                             |
| `idempotency` | yes, kept 30 minutes                                 | `idempotencyKey` in the body's `headers`                                                                               |

Status mapping for `get`: a scheduled email's `status` is `queued`, `inProgress` or `processed`; map
`queued` to `scheduled` and the others to `queued`. A sent email's `events[].name` is free text (`sent`,
`delivered`, `opened`, and others); map the latest by `time` to `sent`, `delivered`, `bounced`,
`complained` or `failed` where the word matches, and to `unknown` otherwise. Keep Brevo's word in
`providerStatus`.

## Limits

- Batch: up to 1000 versions, 2000 recipients per call and 99 per version; `params` at most 100 KB each and
  1000 KB in all; 6000 calls an hour.
- `scheduledAt` at most 72 hours ahead (stated on the guide, not the reference); a scheduled email may go
  out up to 5 minutes late.
- Names in `{ email, name }` at most 70 characters.
- Attachment size limits are not confirmed on a page that could be read.

## Known traps

- A scheduled send answers 202, and its body is not documented. Confirm against a sandbox account before
  shipping where the id comes from.
- A batch version carries no attachments and no time of its own, and `tags` and `headers` apply to the whole
  call, so an item with any of them is refused before the request.
- The idempotency key must be a UUID. RelKit's `idempotencyKey` is any string, so the adapter derives a
  UUID from it (for example a version 5 UUID of the key), the same key giving the same UUID.
- The idempotency key is documented in words only for batches; a single send shows it only in an example.
  The header name's case differs between pages (`idempotencyKey`, `IdempotencyKey`).
- `headers` takes non-standard headers only, and Brevo enforces Title-Case names.
- A message id keeps its angle brackets in every lookup and in `cancel`.

## Sources

All read on 12 December 2026.

- Send: https://developers.brevo.com/reference/send-transac-email.md
- Delete scheduled: https://developers.brevo.com/reference/delete-scheduled-email-by-id.md
- Fetch scheduled: https://developers.brevo.com/reference/get-scheduled-email-by-id.md
- List emails: https://developers.brevo.com/reference/get-transac-emails-list.md
- Email content and events: https://developers.brevo.com/reference/get-transac-email-content.md
- Event report: https://developers.brevo.com/reference/get-email-event-report.md
- Batch guide: https://developers.brevo.com/docs/batch-send-transactional-emails.md
- Idempotency guide: https://developers.brevo.com/docs/heterogenous-versions-batch-emails.md
- Schedule guide: https://developers.brevo.com/docs/schedule-batch-sendings.md

## Acceptance checks

- The email conformance suite (`@relkit/testing/emails-conformance`) passes, with the capabilities above.
- A stub test covers each field of the table above and each declared operation, including both lookups of
  `get` and the UUID derived from the idempotency key.
- No provider SDK is a dependency: the package depends on `relkit` alone.
- Startup under `relkit start` names `BREVO_API_KEY` when it is missing.
- `apiKey` takes an environment binding, so two entries of `brevo()` can be configured.
- The adapter has its row in the CLI's table of email providers, a documentation page with a capability
  table, a Labs entry in the maturity table, and a changeset.
