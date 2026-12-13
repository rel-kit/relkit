# Adapter sheet: Mailgun

Status: prepared, not built. Build it from this sheet and `templates/email-provider-starter`, following
the guide "Author an email adapter". When the adapter ships, delete this sheet: its facts move into the
adapter's tests and its documentation page.

## Names

| Item                     | Value                                                                                                                                                                                         |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Package                  | `@relkit/mailgun`                                                                                                                                                                             |
| Factory                  | `mailgun()`                                                                                                                                                                                   |
| Adapter id               | `mailgun`                                                                                                                                                                                     |
| Variables                | `MAILGUN_API_KEY` (secret), `MAILGUN_DOMAIN`                                                                                                                                                  |
| Option for each variable | `apiKey`, a secret environment binding, and `domain`, a value or an environment binding: `mailgun({ apiKey: env.secret("NEWS_MAILGUN_API_KEY"), domain: env.string("NEWS_MAILGUN_DOMAIN") })` |
| Other options            | `from`, `timeout`, `region` (`"us"` or `"eu"`)                                                                                                                                                |
| `provider` extras        | none in the first version                                                                                                                                                                     |

## Endpoint and authentication

- `POST https://api.mailgun.net/v3/{domain}/messages`, `multipart/form-data`. With `region: "eu"` the host
  is `api.eu.mailgun.net` (not stated on the pages read; confirm before shipping).
- HTTP Basic with the user `api` and the key as the password.

## Fields of send

| RelKit field      | Mailgun field                                                         |
| ----------------- | --------------------------------------------------------------------- |
| `from`            | `from`                                                                |
| `to`, `cc`, `bcc` | `to`, `cc`, `bcc`, one form field per address                         |
| `replyTo`         | `h:Reply-To`                                                          |
| `subject`         | `subject`                                                             |
| HTML, text        | `html`, `text`                                                        |
| `headers`         | `h:<Name>`, one form field per header                                 |
| `tags`            | `v:<key>`, one form field per pair                                    |
| `attachments`     | `attachment`, one file part each, with its file name and content type |
| `idempotencyKey`  | none                                                                  |
| `scheduledAt`     | `o:deliverytime`, an RFC 2822 date                                    |
| Id returned       | `id`                                                                  |

## Capabilities

| Capability    | Declared                       | Endpoint                                                                                        |
| ------------- | ------------------------------ | ----------------------------------------------------------------------------------------------- |
| `schedule`    | yes, 3 or 7 days ahead by plan | `o:deliverytime` on `POST /v3/{domain}/messages`                                                |
| `update`      | no                             | none                                                                                            |
| `cancel`      | no                             | the only delete, `DELETE /v3/{domain}/envelopes`, removes every scheduled message of the domain |
| `status`      | no in the first version        | the Logs API, `POST /v1/analytics/logs` with a `message_id` filter                              |
| `batch`       | no                             | recipient variables share one body, so they cannot carry a RelKit batch                         |
| `idempotency` | no                             | none documented                                                                                 |

## Limits

- 25 MB per message.
- The `o:`, `h:`, `v:` and `t:` options together at most 16 KB, so large `tags` or `headers` are refused.
- `o:deliverytime` at most 3 days ahead, or 7 with a plan that stores 7 days or more; a domain's
  `message_ttl` overrides both.
- `v:` values over 4 KB are truncated in events.

## Known traps

- The body is a form and not JSON, so the starter's JSON request helper does not apply. Build it with
  `FormData` and let `fetch` set the boundary.
- `o:tag` takes plain strings, at most 3 per message, ASCII only, 128 characters each. RelKit's `tags` are
  pairs, so they go to `v:` variables instead.
- The reply address has no field of its own; send it as the header `h:Reply-To`.
- The older Events API is deprecated; a later `status` should use the Logs API.

## Sources

All read on 12 December 2026.

- Send:
  https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/post-v3--domain-name--messages.md
- Scheduling: https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/schedule-delivery.md
- Tagging: https://documentation.mailgun.com/docs/mailgun/user-manual/tracking-messages/track-tagging.md
- Delete envelopes:
  https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/delete-v3--domain-name--envelopes.md
- Size: https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/send-http.md
- Logs API: https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/logs/post-v1-analytics-logs.md
- Events (deprecated): https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/events.md
- Reply-To: https://github.com/mailgun/mailgun.js (README)

## Acceptance checks

- The email conformance suite (`@relkit/testing/emails-conformance`) passes, with the capabilities above.
- A stub test covers each field of the table above, decoded from the form, and each declared operation.
- No provider SDK is a dependency: the package depends on `relkit` alone.
- Startup under `relkit start` names `MAILGUN_API_KEY` and `MAILGUN_DOMAIN` when they are missing.
- `apiKey` and `domain` take environment bindings, so two entries of `mailgun()` can be configured.
- The adapter has its row in the CLI's table of email providers, a documentation page with a capability
  table, a Labs entry in the maturity table, and a changeset.
