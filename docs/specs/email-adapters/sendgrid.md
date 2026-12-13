# Adapter sheet: SendGrid

Status: prepared, not built. Build it from this sheet and `templates/email-provider-starter`, following
the guide "Author an email adapter". When the adapter ships, delete this sheet: its facts move into the
adapter's tests and its documentation page.

## Names

| Item                     | Value                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| Package                  | `@relkit/sendgrid`                                                                                      |
| Factory                  | `sendgrid()`                                                                                            |
| Adapter id               | `sendgrid`                                                                                              |
| Variables                | `SENDGRID_API_KEY` (secret)                                                                             |
| Option for each variable | `apiKey`, a secret environment binding: `sendgrid({ apiKey: env.secret("NEWS_SENDGRID_API_KEY") })`     |
| Other options            | `from`, `timeout`, `region` (`"global"` or `"eu"`)                                                      |
| `provider` extras        | `{ ipPoolName?: string; asm?: { groupId: number; groupsToDisplay?: number[] }; categories?: string[] }` |

## Endpoint and authentication

- `POST https://api.sendgrid.com/v3/mail/send`, JSON. With `region: "eu"` the host is
  `api.eu.sendgrid.com`.
- Header `Authorization: Bearer <key>`.

## Fields of send

| RelKit field      | SendGrid field                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `from`            | `from`, an object `{ email, name }`                                                      |
| `to`, `cc`, `bcc` | one entry of `personalizations`, with `to`, `cc` and `bcc` as lists of `{ email, name }` |
| `replyTo`         | `reply_to`, an object                                                                    |
| `subject`         | `subject`                                                                                |
| HTML, text        | `content`: `{ type: "text/plain", value }` first, then `{ type: "text/html", value }`    |
| `headers`         | `headers`, an object                                                                     |
| `tags`            | `custom_args`, an object                                                                 |
| `attachments`     | `attachments`, each `{ content, filename, type }` with `content` in Base64               |
| `idempotencyKey`  | none                                                                                     |
| `scheduledAt`     | `send_at`, Unix seconds                                                                  |
| Id returned       | the `X-Message-ID` response header; the answer is 202 with no body                       |

## Capabilities

| Capability    | Declared                  | Endpoint                                                                                                          |
| ------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `schedule`    | yes, up to 72 hours ahead | `send_at` on `POST /v3/mail/send`                                                                                 |
| `update`      | no                        | a scheduled send can be cancelled or paused, not moved                                                            |
| `cancel`      | yes, by batch id          | `POST /v3/mail/batch` before the send, then `POST /v3/user/scheduled_sends` with `{ batch_id, status: "cancel" }` |
| `status`      | no in the first version   | `GET /v3/logs/{sg_message_id}` or the paid Email Activity API                                                     |
| `batch`       | no                        | personalizations share one body, so they cannot carry a RelKit batch                                              |
| `idempotency` | no                        | none documented                                                                                                   |

`cancel` needs a batch id that SendGrid issues before the send. For a send with `scheduledAt`, the adapter
asks `POST /v3/mail/batch` for a `batch_id`, sends with `batch_id`, and returns an `id` that carries both,
such as `<X-Message-ID>:<batch_id>`. `cancel(id)` reads the batch id back from it.

## Limits

- 30 MB per email, attachments included.
- `send_at` at most 72 hours ahead.
- `to`, `cc` and `bcc` at most 1000 entries each.
- `custom_args` at most 10,000 bytes.
- `categories` at most 10 strings; `ip_pool_name` up to 64 characters.

## Known traps

- The message id is only in the `X-Message-ID` response header, which only the glossary page documents.
- A cancel less than 10 minutes before the scheduled time is not guaranteed, and a second cancel of the same
  batch answers 400.
- A scheduled send without `batch_id` cannot be cancelled at all, so a scheduled send always asks for one.
- `headers` cannot override `x-sg-id`, `x-sg-eid`, `received`, `dkim-signature` or `Content-Type`.
- Status needs a paid add-on (Email Activity) or the Logs API. The full message id begins with the
  `X-Message-ID`, which a support article matches as a prefix; how to reach the Logs API's `sg_message_id`
  from it is not documented, so the first version does not declare `status`.
- EU regional subusers produce no Email Activity data.

## Sources

All read on 12 December 2026.

- OpenAPI files: https://github.com/twilio/sendgrid-oai (`spec/json/tsg_mail_v3.json`,
  `tsg_scheduled_sends_v3.json`, `tsg_email_activity_v3.json`, `tsg_logs_v3.json`)
- Mail Send: https://www.twilio.com/docs/sendgrid/api-reference/mail-send
- X-Message-ID: https://www.twilio.com/docs/sendgrid/glossary/x-message-id
- Matching the id:
  https://support.sendgrid.com/hc/en-us/articles/35804743679259-How-To-Filter-results-with-Activity-Feed-API-for-X-Message-ID

## Acceptance checks

- The email conformance suite (`@relkit/testing/emails-conformance`) passes, with the capabilities above.
- A stub test covers each field of the table above and each declared operation, including the batch id
  that a scheduled send asks for and that `cancel` reads back.
- No provider SDK is a dependency: the package depends on `relkit` alone.
- Startup under `relkit start` names `SENDGRID_API_KEY` when it is missing.
- `apiKey` takes an environment binding, so two entries of `sendgrid()` can be configured.
- The adapter has its row in the CLI's table of email providers, a documentation page with a capability
  table, a Labs entry in the maturity table, and a changeset.
