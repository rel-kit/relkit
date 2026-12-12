# Research for spike tasks 1.6 and 1.10 (add-emails-and-pdfs)

Every fact was read on 2026-12-12 from the source linked beside it. "Not confirmed" means the source does not state it. Nothing here was run against a live API. Files were pulled into a scratch folder outside the repository for reading; nothing was installed in the repository.

---

# TASK A (1.10): the seven providers

## A1. Resend

Sources (all read 2026-12-12):
- Send: https://resend.com/docs/api-reference/emails/send-email.md
- Batch: https://resend.com/docs/api-reference/emails/send-batch-emails.md
- Retrieve: https://resend.com/docs/api-reference/emails/retrieve-email.md
- Update: https://resend.com/docs/api-reference/emails/update-email.md
- Cancel: https://resend.com/docs/api-reference/emails/cancel-email.md
- Events list: https://resend.com/docs/dashboard/emails/manage-emails.md#understand-email-events
- Schedule: https://resend.com/docs/dashboard/emails/schedule-email.md
- Idempotency: https://resend.com/docs/dashboard/emails/idempotency-keys.md
- Errors / limits / User-Agent: https://resend.com/docs/api-reference/errors.md , https://resend.com/docs/api-reference/rate-limit.md , https://resend.com/docs/api-reference/introduction.md
- OpenAPI (machine readable): https://raw.githubusercontent.com/resend/resend-openapi/main/resend.yaml

| Item | Fact |
| --- | --- |
| send | `POST https://api.resend.com/emails`; returns `{ id }` |
| sendBatch | `POST /emails/batch`, "up to 100 emails in a single API call"; body is an array of the same shape as send; response `data[]` in request order, each `{ id }` |
| get | `GET /emails/{id}`; read `last_event` (also returns `scheduled_at`, `message_id`, `tags`, `reply_to`, `cc`, `bcc`) |
| update (reschedule) | `PATCH /emails/{id}` body `{ "scheduled_at": ISO 8601 or natural language }`; returns `{ object, id }` |
| cancel | `POST /emails/{id}/cancel`; returns `{ object, id }`. "a cancelled email cannot be scheduled again": not confirmed (no page read says it) |
| scheduling field | `scheduled_at` (ISO 8601, or natural language such as `in 1 min`). Furthest: "Emails can be scheduled up to 30 days in advance" (schedule page) |
| idempotency | Header `Idempotency-Key`, max 256 characters (the errors page also says 1 to 256), kept 24 hours. Same key + different body = 409 `invalid_idempotent_request`; same key in flight = 409 `concurrent_idempotent_requests`. Applies to send and to batch (one key for the whole batch call). SMTP uses `Resend-Idempotency-Key` |
| batch limits | max 100 items. Attachments: "The `attachments` field isn't supported yet" on batch. `scheduled_at` is listed as a body parameter of each batch item. `tags`, `headers`, `cc`, `bcc`, `reply_to` are also listed per item. (The OpenAPI file types each batch item as the full SendEmailRequest, including `attachments`, but the prose page says not supported; follow the page.) |
| auth / traps | `Authorization: Bearer`. A `User-Agent` header is required, otherwise 403 (error code 1010). Rate limit: default 10 requests/second per team, 429 over it |

`last_event` exact strings (manage-emails page, and the `enum` of `last_event` in the OpenAPI `Email` schema, which also allows `null`):
`bounced`, `canceled`, `clicked`, `complained`, `delivered`, `delivery_delayed`, `failed`, `opened`, `queued`, `scheduled`, `sent`, `suppressed`.

- The value for a cancelled email is `canceled` (one "l"; the page says "The scheduled email was canceled (by user)").
- `queued` means "The email created from Broadcasts or Batches is queued for delivery".
- `delivery_delayed` means a temporary issue; Resend retries up to 14 hours, then marks it `bounced`.

Request fields (send page + OpenAPI `SendEmailRequest`):

| RelKit | Resend field |
| --- | --- |
| from | `from` |
| to / cc / bcc | `to` (string or array, max 50), `cc`, `bcc` (string or array) |
| reply address | `reply_to` (string or array of strings) |
| subject / html / text | `subject`, `html`, `text` |
| headers | `headers` (object) |
| tags / metadata | `tags`: array of `{ name, value }`; each only ASCII letters, digits, `_`, `-`; each at most 256 characters |
| attachments | `attachments`: array of `{ content (Base64 string or buffer), filename, path (hosted file), content_type, content_id }`; "max 40MB per email, after Base64 encoding" |
| idempotency key | header `Idempotency-Key` (see above) |
| other | `scheduled_at`, `template { id, variables }`, `topic_id`, `react` (Node SDK only) |

---

## A2. useSend

Sources (read 2026-12-12):
- OpenAPI: https://docs.usesend.com/api-reference/openapi.json (servers: `https://app.usesend.com/api`; paths are `/v1/...`; security: Bearer)
- Source: https://github.com/usesend/useSend (AGPL-3.0)
  - Schema: https://github.com/usesend/useSend/blob/main/apps/web/src/server/public-api/schemas/email-schema.ts
  - Service (send, update, cancel): https://github.com/usesend/useSend/blob/main/apps/web/src/server/service/email-service.ts
  - SES transport (attachment encoding): https://github.com/usesend/useSend/blob/main/apps/web/src/server/aws/ses.ts
  - SDK base URL: https://github.com/usesend/useSend/blob/main/packages/sdk/src/usesend.ts (`usesend-js` 1.6.3)
  - Docs (Python page shows base64 and scheduling): https://github.com/usesend/useSend/blob/main/apps/docs/get-started/python.mdx

| Item | Fact |
| --- | --- |
| send | `POST https://app.usesend.com/api/v1/emails`; returns `{ emailId }` |
| sendBatch | `POST /api/v1/emails/batch`; body is an array, `maxItems: 100`; response `{ data: [{ emailId }] }` |
| get | `GET /api/v1/emails/{emailId}`; response carries `emailEvents[]` (`emailId`, `status`, `createdAt`, `data`) and NO `latestStatus` or `scheduledAt` (the list endpoint `GET /api/v1/emails` has `latestStatus` and `scheduledAt` but cannot filter by id). Event order is not stated, so take the latest by `createdAt` |
| update | `PATCH /api/v1/emails/{emailId}` body `{ "scheduledAt": date-time }` (required); returns `{ emailId }`. Source: only allowed while latest status is `SCHEDULED`, otherwise 400 "Email already processed" |
| cancel | `POST /api/v1/emails/{emailId}/cancel`; returns `{ emailId }`. Same rule: only while `SCHEDULED`; sets `CANCELLED` |
| scheduling field | `scheduledAt`, ISO 8601 with offset (source: `z.string().datetime({ offset: true })`). Furthest time: no upper limit appears in the schema, the service (`delay = max(0, scheduledAt - now)` into a queue) or the docs; "not confirmed" (no documented maximum) |
| idempotency | Header `Idempotency-Key`, 1 to 256 characters, entries expire after 24 hours. Same key + same body returns the original `emailId` with 200; different body 409 `NOT_UNIQUE`; same key in flight 409. Documented on both `POST /v1/emails` and `POST /v1/emails/batch` |
| batch items | Each item uses the same schema as send, so attachments (max 10) and `scheduledAt` are allowed per item. Max 100 items |
| status values | `SCHEDULED`, `QUEUED`, `SENT`, `DELIVERY_DELAYED`, `BOUNCED`, `REJECTED`, `RENDERING_FAILURE`, `DELIVERED`, `OPENED`, `CLICKED`, `COMPLAINED`, `FAILED`, `CANCELLED`, `SUPPRESSED` (same enum for `latestStatus` and `emailEvents[].status`) |
| self-hosted base | The SDK builds `${url}/api/v1` from the instance URL (default `https://app.usesend.com`, or env `USESEND_BASE_URL`). So self-hosted is `{url}/api/v1/emails`, no extra path. Confirmed from SDK source and https://github.com/usesend/useSend/blob/main/apps/docs/self-hosting/overview.mdx (`USESEND_BASE_URL: "https://your-usesend-instance.com"`) |

Send body fields (OpenAPI `POST /v1/emails`, required `to`, `from`):
`to` (string or array), `from`, `subject` (min length 1; optional with `templateId`), `templateId`, `variables` (string map), `replyTo` (string or array), `cc` (string or array), `bcc` (string or array), `text` (nullable, min 1), `html` (nullable, min 1), `headers` (object of non-empty strings), `attachments` (array, max 10, each `{ filename, content }` both required), `scheduledAt`, `inReplyToId` (nullable). A refine requires `subject` or `templateId`, and `text` or `html`.

Attachment encoding: the OpenAPI and the schema give `content` as a plain string ("Consider base64 validation if needed" comment). The SES transport sets `encoding: "base64"` on each attachment, and the Python guide marks the sample content `# base64` (`SGVsbG8gd29ybGQ=`). So: Base64 string; there is no content-type field (the type is not settable). Size limit and rate limits: not documented.

Tags / metadata: no field. Custom headers go in `headers`. Docs say only `X-Usesend-Email-ID` and `References` are managed (python.mdx).

---

## A3. Amazon SES (API v2)

Sources (read 2026-12-12):
- SendEmail: https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html
- Message (Headers max 15, Subject RFC 2047): https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_Message.html
- MessageHeader: https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_MessageHeader.html
- MessageTag: https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_MessageTag.html
- Attachment: https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_Attachment.html
- GetMessageInsights: https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_GetMessageInsights.html
- Quotas: https://docs.aws.amazon.com/ses/latest/dg/quotas.html
- Signing name: npm package `@aws-sdk/client-sesv2` 3.1189.0 (tarball read in the scratchpad), file `dist-cjs/index.js`, `resolveClientEndpointParameters`

| Item | Fact |
| --- | --- |
| send | `POST /v2/email/outbound-emails` (host `email.{region}.amazonaws.com`); returns `{ MessageId }`. Note: "It's possible for Amazon SES to accept a message without sending it" (virus in attachment, bad template data) |
| sendBatch | none usable: `SendBulkEmail` is `POST /v2/email/outbound-bulk-emails`, one template + per-entry replacements, not different messages |
| get | none declared. `GetMessageInsights` is `GET /v2/email/insights/{MessageId}/`, "no more than once per second" |
| update / cancel | none (no scheduling field exists in SendEmail) |
| scheduling | none (SendEmail has no schedule parameter) |
| idempotency | none (SendEmail has no idempotency or client-token parameter) |
| SigV4 signing service name | `ses`. In `@aws-sdk/client-sesv2` 3.1189.0: `defaultSigningName: "ses"` (and the multi-region endpoint rule uses sigv4a with `signingName: "ses"`). Service id `SESv2`. Not stated on any AWS doc page, only in the SDK source |
| GetMessageInsights needs VDM | Official API page does NOT say. The AWS blog (31 Aug 2023) calls message-level delivery and engagement history "an integrated part of the SES Virtual Deliverability Manager experience", lists "last 30 days", and says "if you have Virtual Deliverability Manager enabled" ( https://aws.amazon.com/blogs/messaging-and-targeting/improve-email-delivery-rates-with-email-delivery-and-engagement-history-for-every-email ). A third-party emulator PR (https://github.com/floci-io/floci/pull/4157) reports a real 404 NotFoundException "To use this feature you must enable Virtual Deliverability Manager". Verdict: very likely needs VDM, but no AWS API page states it: treat as "reported, not confirmed by an AWS reference page" |

Insights status data: response is `Insights[].Events[].Type` plus `Details.Bounce`/`Complaint`; the exact `Type` strings are not listed on the reference page (not confirmed). Irrelevant if `status` is not declared.

Request fields (`Content.Simple`):

| RelKit | SES field |
| --- | --- |
| from | `FromEmailAddress` |
| to / cc / bcc | `Destination.ToAddresses`, `CcAddresses`, `BccAddresses`; "50 recipients per message" counting To, CC and BCC together (quotas page) |
| reply address | `ReplyToAddresses` (array of strings) |
| subject | `Content.Simple.Subject.Data` ("can only contain 7-bit ASCII", otherwise RFC 2047 encoded-word) |
| html / text | `Content.Simple.Body.Html.Data`, `Body.Text.Data` (each with optional `Charset`) |
| headers | `Content.Simple.Headers`: array of `{ Name, Value }`, 0 to 15 items; Name 1 to 126 characters, printable ASCII without `:`; Value up to 995 characters; name+value at most 996 |
| tags | `EmailTags`: array of `{ Name, Value }`; each ASCII letters, digits, `_`, `-`; each at most 256 characters |
| attachments | `Content.Simple.Attachments`: `{ FileName (max 255), RawContent (base64 over HTTPS), ContentType (max 78), ContentDisposition ATTACHMENT or INLINE, ContentId (max 78), ContentTransferEncoding BASE64/QUOTED_PRINTABLE/SEVEN_BIT, ContentDescription }`. "40 MB per message (after base64 encoding)" for v2 |
| idempotency key | none |
| extras | `ConfigurationSetName`, `ConfigurationOverrides.Tracking`, `FeedbackForwardingEmailAddress`, `EndpointId`, `ListManagementOptions`, `TenantName`, `FromEmailAddressIdentityArn` |

Account limits (quotas page): sandbox = 200 emails per 24 hours, 1 email per second. Out of sandbox varies by use case.

---

## A4. Postmark

Sources (read 2026-12-12):
- Email API: https://postmarkapp.com/developer/api/email-api
- Messages API: https://postmarkapp.com/developer/api/messages-api
- Send guide: https://postmarkapp.com/developer/user-guide/send-email-with-api
- Metadata FAQ: https://postmarkapp.com/support/article/1125-custom-metadata-faq
- Idempotency: https://postmarkapp.com/support/article/what-is-an-idempotency-key
- Bulk API: https://postmarkapp.com/developer/api/bulk-email

| Item | Fact |
| --- | --- |
| send | `POST https://api.postmarkapp.com/email`, header `X-Postmark-Server-Token`; returns `MessageID` |
| sendBatch | `POST /email/batch`; "up to 500 messages per API call, and up to 50 MB payload size, including attachments"; each item may carry its own `Attachments`; answers 200-level even when single messages fail, so read each item's `ErrorCode` |
| get | `GET /messages/outbound/{messageid}/details`. `Status` is `Sent`, `Processed` or `Queued` ("Possible statuses: Sent, Processed, or Queued"). `MessageEvents[].Type` is one of `SubscriptionChanged`, `Delivered`, `Transient`, `Opened`, `LinkClicked`, `Bounced`. Messages expire after the retention period (45 days default, 7 to 365) |
| scheduling | none on any page read. The Postmark pages show no schedule field; a comparison site claims the support docs say scheduling is unavailable, but I did not read that Postmark page ("not confirmed"). Message Streams page not read |
| idempotency | none. Official support article (last updated 30 Sep 2025): "At this time, Postmark does not currently support an idempotency key feature" |
| update / cancel | none |
| size | "Total message size, including attachments, can be up to 10MB" (Postmark counts after Base64) |
| from / to / cc / bcc / reply | `From` (max 255), `To`, `Cc`, `Bcc`: comma separated strings, "Max 50 recipients - To, CC, BCC combined", each address max 254; `ReplyTo` comma separated |
| subject / bodies | `Subject` (max 2000), `HtmlBody`, `TextBody` (one required) |
| headers | `Headers`: list of `{ Name, Value }` |
| tags | single `Tag` string (max 1000 characters, one per message), and `Metadata` object: up to 10 fields, name at most 20 characters, value at most 80 (Metadata FAQ). Duplicate keys rejected even by case |
| attachments | `Attachments`: `{ Name, Content (Base64), ContentType, ContentID }` |
| extras | `MessageStream` (default `outbound`), `TrackOpens`, `TrackLinks` |
| test token | `POSTMARK_API_TEST` in `X-Postmark-Server-Token` "pass[es] ... send test emails that don't actually get delivered" (https://postmarkapp.com/developer/api/overview) |
| bulk | A separate Bulk API (`POST /email/bulk`, statuses `Accepted`, `Processing`, `Completed`, `Cancelled`) exists for one broadcast message to many recipients; it is not a batch of different messages |

---

## A5. SendGrid

Sources (read 2026-12-12):
- OpenAPI repo: https://github.com/twilio/sendgrid-oai (files `spec/json/tsg_mail_v3.json`, `tsg_scheduled_sends_v3.json`, `tsg_email_activity_v3.json`, `tsg_logs_v3.json`)
- Mail Send overview: https://www.twilio.com/docs/sendgrid/api-reference/mail-send
- X-Message-ID glossary: https://www.twilio.com/docs/sendgrid/glossary/x-message-id
- Support article on matching: https://support.sendgrid.com/hc/en-us/articles/35804743679259-How-To-Filter-results-with-Activity-Feed-API-for-X-Message-ID

| Item | Fact |
| --- | --- |
| send | `POST https://api.sendgrid.com/v3/mail/send` (EU: `https://api.eu.sendgrid.com`, listed as a server for EU regional subusers); returns 202 with no body |
| sendBatch | none for RelKit (personalizations `maxItems: 1000`, each with its own `to/cc/bcc/subject/headers/custom_args/send_at/substitutions`, but one shared content/attachments set per call) |
| scheduling | `send_at` (Unix seconds), message-level and per personalization. "A send cannot be scheduled more than 72 hours in advance" |
| cancel | `POST /v3/user/scheduled_sends` body `{ batch_id, status: "cancel" or "pause" }`; only for sends that carried a `batch_id` ("If you have scheduled a send using `/mail/send` and `send_at` but no `batch_id`, the send ... will not be returned by this endpoint"). "Scheduled sends cancelled less than 10 minutes before the scheduled time are not guaranteed to be cancelled." Batch id is created with `POST /v3/mail/batch` (201 `{ batch_id }`) and passed as `batch_id` in the send. The cancellation can be changed with `PATCH` and removed with `DELETE` on `/v3/user/scheduled_sends/{batch_id}`. Repeating a cancel on a cancelled send is 400 |
| update (reschedule) | none (only cancel/pause) |
| idempotency | none documented (no idempotency parameter in the spec or the overview page; "not found") |
| size | "The total size of your email, including attachments, must be less than 30MB" (overview page) |
| X-Message-ID | Returned in the Mail Send response header `X-Message-ID`. The glossary says only: use it to track Event Webhook events and store it. The support article (official) says the X-Message-ID "is specific to the API request prior to messages being broken up individually", and the full per-message id is longer: Activity Feed matches it with `GET /v3/messages?query=msg_id LIKE '<X-Message-ID>%'` (prefix match). The Email Activity API needs a paid add-on ("You must purchase additional email activity history"). Per-message status: `GET /v3/messages/{msg_id}` (Activity, needs add-on; "For Regional (EU) subusers, no data will be generated") or `GET /v3/logs/{sg_message_id}` (Email Logs API; 404 when older than the retention period; whether it needs an add-on is not stated). The prefix rule between X-Message-ID and the full id is stated by the support article for Activity Feed; that `/v3/logs/{sg_message_id}` accepts only the full id is implied, not stated |
| status values | Email Activity `status`: `processed`, `delivered`, `not_delivered`. Email Logs `status`: `processed`, `delivered`, `deferred`, `dropped`, `bounced`, `blocked` |
| to/cc/bcc | `personalizations[].to` (array), `cc`, `bcc` (each max 1000 items) |
| reply address | `reply_to` (object), or `reply_to_list` (array, max 1000; use one of the two) |
| subject / content | `subject`, `content[]` of `{ type, value }` (`text/plain`, `text/html`) |
| headers | `headers` (object; cannot override `x-sg-id`, `x-sg-eid`, `received`, `dkim-signature`, `Content-Type`, ...) |
| tags / metadata | `categories` (array, max 10 strings) and `custom_args` (object, total at most 10,000 bytes, per message and per personalization) |
| attachments | `attachments[]` `{ content (Base64), type, filename, disposition, content_id }` |
| extras | `ip_pool_name` (max 64), `asm { group_id, groups_to_display }`, `categories`, `mail_settings.sandbox_mode`, `tracking_settings`, `template_id` |

---

## A6. Mailgun

Sources (read 2026-12-12):
- Send reference: https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/post-v3--domain-name--messages.md
- Scheduling: https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/schedule-delivery.md
- Tagging: https://documentation.mailgun.com/docs/mailgun/user-manual/tracking-messages/track-tagging.md
- Delete envelopes: https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/delete-v3--domain-name--envelopes.md (listed in the messages index)
- Send via HTTP (size): https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/send-http.md
- Events (deprecated): https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/events.md ; Logs API: https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/logs/post-v1-analytics-logs.md
- Reply-To: https://help.mailgun.com/hc/en-us/articles/4401814149147-Reply-To-Addresses (as reported by search) and the official SDK README https://github.com/mailgun/mailgun.js ("h:Reply-To to specify Reply-To address")

| Item | Fact |
| --- | --- |
| send | `POST /v3/{domain_name}/messages`, HTTP Basic (`api`:key), `multipart/form-data` (required for attachments); 200 `{ id, message }`. Hosts: US `api.mailgun.net`, EU `api.eu.mailgun.net` (the EU host is not on the pages I read; treat as "not confirmed here") |
| sendBatch | none: batch is `recipient-variables` (JSON map, "Maximum 1,000 recipients per batch"), one body for every recipient |
| scheduling | `o:deliverytime`, RFC 2822 date. "Depending on your plan, you can schedule messages up to 3 or 7 days in advance. If your domain has a custom message_ttl ... this value determines the maximum scheduling duration." Schedule page: "If your billing plan supports 7 or more days of storage ... up to 7 days" |
| cancel | `DELETE /v3/{domain_name}/envelopes` "Deletes all scheduled and undelivered mail from the domain queue" (not per message) |
| update | none |
| get by id | The old Events API (`GET /v3/{domain_name}/events`, filter `message-id`) is marked deprecated in favour of the Logs API `POST /v1/analytics/logs` (filter attribute `message_id`; the response has `items[].event`). Event types: `accepted`, `rejected`, `delivered`, `failed` (severity temporary or permanent), `opened`, `clicked`, `unsubscribed`, `complained`, `stored`. Event data kept 30 days (user manual). So a lookup by id does exist in the second version |
| idempotency | none documented on the send reference (the only "idempotency key" mention is `o:inbox-placement-test-key`, an unrelated Inbox Placement feature) |
| reply address | no dedicated field; `h:Reply-To` through the generic `h:` header prefix (official SDK README and help-centre article). The send reference lists only the generic `h:X-My-Header` |
| tags | `o:tag` (array). Tagging page: "A single message may be marked with up to 3 tags. Tags are case insensitive and should be ascii only. The maximum length of characters is 128", 100,000 tags per domain. The "10" the design mentions was not found on any page I read |
| custom variables | `v:<name>` (anything over 4 KB truncated in events); "Send options (parameters starting with o:, h:, v:, or t:) are limited to 16KB total" |
| size | "The maximum message size Mailgun supports is 25MB" (send-http page) |
| attachments | `attachment` (file parts, repeated), `inline` |
| other | `from`, `to`, `cc`, `bcc` (arrays), `subject`, `text`, `html`, `amp-html`, `template`, `t:variables`, `o:tracking*` |

---

## A7. Brevo

Sources (read 2026-12-12; all pages fetched as `.md` from developers.brevo.com):
- Send: https://developers.brevo.com/reference/send-transac-email.md (also served at /reference/sendtransacemail.md)
- Delete scheduled: https://developers.brevo.com/reference/delete-scheduled-email-by-id.md
- Fetch scheduled: https://developers.brevo.com/reference/get-scheduled-email-by-id.md
- List emails: https://developers.brevo.com/reference/get-transac-emails-list.md
- Email content / events: https://developers.brevo.com/reference/get-transac-email-content.md
- Event report: https://developers.brevo.com/reference/get-email-event-report.md
- Batch guide: https://developers.brevo.com/docs/batch-send-transactional-emails.md
- Idempotency guide: https://developers.brevo.com/docs/heterogenous-versions-batch-emails.md
- Schedule guide: https://developers.brevo.com/docs/schedule-batch-sendings.md

| Item | Fact |
| --- | --- |
| send | `POST https://api.brevo.com/v3/smtp/email`, header `api-key`; 201 `{ messageId }` (or `messageIds` with versions; example `"<201798300811.5787683@relay.domain.com>"`, with angle brackets); 202 "Transactional email scheduled successfully" with no documented body |
| sendBatch | `messageVersions` on the same call. Guide: "up to 1000 message versions", "Maximum 2000 total recipients per API request", "Maximum 99 recipients per message version", `params` objects each at most 100 KB and 1000 KB in all; the endpoint can be called 6000 times an hour (100 a minute) |
| per-version fields | Only `to` (required), `cc`, `bcc`, `replyTo`, `subject`, `htmlContent`, `textContent`, `params` (and `templateId` if a global one exists). NO `attachment`, NO `scheduledAt`, NO `tags`, NO `headers` per version: `scheduledAt`, `attachment`, `tags`, `headers`, `batchId` are top-level and apply to the whole call |
| scheduling | `scheduledAt` UTC, `YYYY-MM-DDTHH:mm:ss.SSSZ`. Schedule guide: "up to 72 hours in the future (from the moment the API request is executed)". The reference page says "Scheduled emails may be delayed by up to 5 minutes" and states no maximum |
| get (scheduled) | `GET /v3/smtp/emailStatus/{identifier}` (messageId in angle brackets, or batchId UUIDv4; data up to 30 days old). Query `status` filter values: `processed`, `inProgress`, `queued`. Guide response shows `batches[]` with `scheduledAt`, `createdAt`, `status` (`queued`, `processed`, `inProgress`) |
| get (sent) | `GET /v3/smtp/emails?messageId=...` (needs one of email, templateId, messageId; last 30 days by default) returns a `uuid`, then `GET /v3/smtp/emails/{uuid}` returns `events[] { name, time }` (examples: `sent`, `delivered`, `opened`; free text). The unaggregated event report `GET /v3/smtp/statistics/events` accepts `event` filter values `bounces`, `hardBounces`, `softBounces`, `delivered`, `spam`, `requests`, `opened`, `clicks`, `invalid`, `deferred`, `blocked`, `unsubscribed`, `error`, `loadedByProxy` and a `messageId` filter |
| cancel | `DELETE /v3/smtp/email/{identifier}`, 204; identifier is a batchId (UUIDv4) or a messageId "enclosed in angle brackets with @ sign" |
| update | none |
| idempotency | `idempotencyKey` is put inside the JSON `headers` object (not an HTTP header). Guide: must be a UUID, TTL 30 minutes, "applies to the entire batch, regardless of how many versions", duplicate within TTL returns a `duplicate_parameter` error. The guide covers only batch sends. But the send reference's own `headers` description gives the example `{"sender.ip":"1.2.3.4", "X-Mailin-custom":"some_custom_value", "IdempotencyKey":"abc-123"}` on the single send endpoint and the error enum has `duplicate_request` and "Request already processed". So the mechanism is on the one endpoint, but no page says in words that a single-recipient send is covered: "partly confirmed, not stated outright". Header name case is inconsistent between pages (`idempotencyKey` vs `IdempotencyKey`) |
| attachment limits | Reference: `attachment[]` `{ url or content (Base64), name (required with content) }`, a long list of allowed extensions, no size stated; with a `templateId` in the Old Template Language the attachment is ignored. Size figures (20 MB total, 4 MB per file, 99 recipients when attaching) appear only in a Brevo help-center article that returned 403 to me and that I saw only through a search summary: "not confirmed from a page I read". The batch guide says only 99 recipients per version |
| to/cc/bcc/reply | `to`, `cc`, `bcc`: arrays of `{ email, name }` (names max 70 characters); `replyTo`: `{ email, name }` (object, one address) |
| sender | `sender: { email, name } or { id }` |
| subject / bodies | `subject`, `htmlContent`, `textContent` |
| headers | `headers`: map (non-standard headers only; Title-Case names are enforced) |
| tags | `tags`: array of strings |
| extras | `templateId`, `params`, `batchId` (UUIDv4, auto generated when omitted) |

---

# TASK B (1.6)

## B1. useSend request body for `send`

See A2 above, the full field list from the OpenAPI at https://docs.usesend.com/api-reference/openapi.json and the schema at https://github.com/usesend/useSend/blob/main/apps/web/src/server/public-api/schemas/email-schema.ts. Summary: `to`, `from` required; `subject`, `templateId`, `variables`, `replyTo`, `cc`, `bcc`, `text`, `html`, `headers`, `attachments` (max 10, `{ filename, content }`, Base64), `scheduledAt`, `inReplyToId`. No tags field. No content-type field on attachments.

## B2. Takumi PDF (`takumi-pdf`, latest 0.22.2)

Source: `npm view takumi-pdf` on 2026-12-12 gave version `0.22.2`, dist-tag latest, modified 2026-12-12T01:52:51Z, license `(MIT OR Apache-2.0)`, peer dependency `react ^18 || ^19`, dependency `@takumi-rs/helpers 2.23.2`, repository https://github.com/kane50613/takumi (directory `takumi-pdf-js`). The tarball was unpacked in the scratchpad; types read from `dist/export.d.mts` and `dist/primitives.d.mts`. Docs: https://takumi.kane.tw/docs/pdf , option table https://github.com/kane50613/takumi/blob/master/docs/content/docs/pdf/reference/render.mdx , fonts and images https://github.com/kane50613/takumi/blob/master/docs/content/docs/pdf/assets.mdx , README in the tarball.

`render(node, options): Promise<Uint8Array>`. Input `node` is JSX, an HTML string, a node tree or Hono markup. `prepare()` and `measure()` also exist, and a `PdfRenderer` class keeps its own font registry. Options (`RenderOptions`):

Page (paged mode, default):
- `size`: `"a3" | "a4" | "a5" | "b4" | "b5" | "jis-b4" | "jis-b5" | "ledger" | "legal" | "letter"` or `{ width, height }` in CSS px at 96 dpi. Default A4.
- `landscape`: boolean.
- `margin`: number, `"auto"`, or `{ top, right, bottom, left }`. Default `"auto"` (37.8 px minimum, grows to fit header or footer).
- `header`, `footer`: JSX, string, node, or `false`. Nodes with the class `pageNumber` or `totalPages` get the counter as text; the `PageNumber`, `TotalPages` and `TargetPageNumber` components come from `takumi-pdf/primitives` (with `format` such as `lower-roman`).
- `pages`: `{ first, last, odd, even }` each `{ header?, footer? }`.
- `pageRanges`: pages to keep.

Single page mode: `viewport: { width, height? }` (cannot combine with the paged options).

Content: `css` (string, rule object or list), `fonts: FontLoader[]` (URL, bytes, descriptor `{ name, data, weight, style, unicodeRange, generic }`, lazy `data()`, `googleFonts()` entries from `@takumi-rs/helpers`; per font `cache` and `optional`), `fontFamilies` (fallback chain), `images` (`[{ src, data }]` or `{ sources, cache }`), `lang`, `uncoveredText` (`"error"` default, `"placeholder"`, `"blank"`), `backgroundColor`, `signal` (AbortSignal).

Document: `metadata { title, description, authors, keywords, creator, creationDate, xmp }`, `outline` (bookmarks from h1 to h6), `attachments` (embedded files), `pdfa` (`"2a" | "2b" | "2u" | "3a" | "3b" | "3u" | "4" | "4f"`), `tagged` (default true; `"ua1"`, `"ua2"`).

Facts relevant to the open points of the design:
- Fonts: "The renderer does not read system fonts. Its only built-in font is Geist, a variable last-resort face for Latin text in weights 300 to 800." A character no registered font covers fails the render by default, naming the character. (assets.mdx). This closes the "default font" question of task 1.12.
- Images: the renderer fetches nothing; pass bytes through `images`. SVG, PNG, JPEG and WebP are supported; GIF is rejected. A colour filter on a JPEG or WebP image fails. `prepare()` can fetch every remote image.
- `@page`: the 0.22.2 type comment and README say CSS `@page` is not supported (use `size`, `landscape`, `margin`), but the current docs on GitHub master say "A `@page` rule wins over [size]" and "PDF output also reads `@page`". The docs are ahead of, or disagree with, the published 0.22.2 types. Not confirmed which is true for 0.22.2 without running.
- The `tw` prop type: `primitives.d.mts` augments React with `interface DOMAttributes<T> { tw?: string }`, and `export.d.mts` imports `./primitives.mjs`, so importing `takumi-pdf` brings the augmentation in. Whether it type-checks under `"jsx": "react-jsx"` with strict settings was not run.
- Install: `npm install takumi-pdf @takumi-rs/helpers` (README).

## B3. CSS variables and `dark:` in the `tw` prop

Source: https://takumi.kane.tw/docs/styles.md (fetched as markdown), and Rust source https://github.com/kane50613/takumi/blob/master/takumi-core/src/style/tw/variant.rs .

- CSS variables: yes. "Values cover custom properties with `var()`". A Tailwind utility reads a custom property the way Tailwind compiles it (`bg-red-500` is `var(--color-red-500)`, `p-4` is `calc(var(--spacing) * 4)`); you declare tokens in `:root` or a Tailwind `@theme` block pasted in, or as a rule object `css: { selector: ":root", style: { "--color-brand-500": "#5b21b6" } }`. `@property` is supported. Arbitrary values such as `bg-[var(--x)]` work ("Arbitrary values work") but the built-in parser "does not cover every Tailwind feature"; the utility table is `takumi-core/src/style/tw/utility.rs`. These docs are in the main styles page, which says it covers the engine in general; the PDF page states `css` takes the same stylesheets ("Stylesheets applied before layout").
- `dark:` variant: the parser lists `dark` as a late variant mapped to `@media (prefers-color-scheme: dark)` (variant.rs line 231). The media feature `prefers-color-scheme` "is `dark` under the `colorScheme: "dark"` option ... otherwise `light`" (styles page). The 0.22.2 PDF `RenderOptions` type has no `colorScheme` option (grep of the `.d.mts` found none), and PDF renders use the media type `print`. So `dark:` parses but, from the docs and the types, never applies to a PDF in 0.22.2 unless something sets the scheme: inferred from docs, not run. The class-based form `[.dark_&]:bg-black` ("the element itself inside a `.dark` ancestor") is documented and works without the media feature. `hover:` and other interactive variants "never apply to a static frame".
- Other variants that do apply: breakpoints such as `md:`, structural (`first:`, `last:`, `odd:`, `even:`, `empty:`, `nth-*`), arbitrary variants, `before:` and `after:`, `print:`, `portrait:`, `landscape:`, `ltr:`, `rtl:`.

## B4. pdfcn theming API

Sources: https://www.pdfcn.dev/docs/installation.md , https://www.pdfcn.dev/docs/themes/professional.md , repo https://github.com/shadcn-labs/pdfcn (default branch `main`, last commit 2026-12-02), files `apps/web/registry/bases/takumi/components/theme-provider.tsx` and `apps/web/registry/types/pdf-themes.ts`. The site says "Built on Takumi and Forme"; two bases (`takumi/` and `forme/` namespaces), distributed with the shadcn CLI (`npx shadcn@latest add @pdfcn/takumi/text`).

- `PdfcnThemeProvider` has exactly two props: `theme?: PdfcnTheme` and `children: ReactNode`. It is NOT a React context: it writes the theme into a module-level variable (`serializedTheme`) and calls the child function component directly, then components read it through `usePdfcnTheme()`. `useSafeMemo` is just `factory()`. Default theme is `professionalTheme`. The `types` file itself says "Since React Context doesn't work in @react-pdf/renderer, the theme is a plain TypeScript object". Consequence: it only works when its direct child is a function component, and it is a render-time global.
- `PdfcnTheme` shape: `{ name, primitives { typography(xs..3xl in pt), spacing(0..16), fontWeights, lineHeights, borderRadius, letterSpacing }, colors { foreground, background, muted, mutedForeground, primary, primaryForeground, border, accent, destructive, success, warning, info } (hex strings only; oklch not supported per the comment), typography { body { fontFamily, fontSize, lineHeight }, heading { fontFamily, fontWeight, lineHeight, fontSize h1..h6 } }, spacing { page margins, sectionGap, paragraphGap, componentGap }, page { size "A4"|"LETTER"|"LEGAL", orientation } }`.
- Theme presets (`apps/web/registry/themes/*.ts`): professional, modern, minimal, executive, corporate, elegant, vivid, forest, blueprint. Install: `npx shadcn@latest add @pdfcn/takumi/theme-minimal` (Takumi) or `@pdfcn/theme-minimal` (Forme).
- Components do not use CSS variables or the `tw` prop: they build inline style objects from the theme tokens (e.g. `createTextStyles(t)`); the Takumi primitives file converts point values to CSS px (`96/72`).
- Primitives: `apps/web/registry/bases/takumi/lib/pdf-primitives.tsx` imports only React types and implements `View`, `Text`, `Image`, `Link`, `Document`, `Page`, `StyleSheet`, `flatten` as plain `div`/`span`/`img`/`a` elements. Of all `.tsx` files in `registry/bases/takumi/components` and `lib`, only `page-number/page-number.tsx` imports an engine package (`takumi-pdf/primitives`, for `PageNumber` and `TotalPages`). Every other import is a `@/registry/...` alias that the shadcn CLI rewrites. So copied pdfcn files can run against a RelKit-provided primitives module, with one place (page-number) that needs `PageNumber` and `TotalPages` re-exported. Inferred from source, not run.

## B5. pdfcn licence

MIT. LICENSE file: https://github.com/shadcn-labs/pdfcn/blob/main/LICENSE ("MIT License, Copyright (c) 2026 Shadcn Labs"); the GitHub API reports `license.spdx_id: MIT`. The site footer links the same file. (Takumi itself is `(MIT OR Apache-2.0)`.)

## B6. Resend, useSend, Amazon SES field map (cc, bcc, reply address, headers, tags/metadata, attachments, idempotency key)

| Option | Resend | useSend | Amazon SES (`SendEmail`) |
| --- | --- | --- | --- |
| cc | `cc` (string or array) | `cc` (string or array) | `Destination.CcAddresses` |
| bcc | `bcc` (string or array) | `bcc` (string or array) | `Destination.BccAddresses` |
| reply address | `reply_to` (string or array) | `replyTo` (string or array) | `ReplyToAddresses` (array) |
| custom headers | `headers` (object) | `headers` (object of non-empty strings) | `Content.Simple.Headers` (array of `{ Name, Value }`, max 15) |
| tags / metadata | `tags` (array of `{ name, value }`, ASCII letters, digits, `_`, `-`, each at most 256) | none (no field) | `EmailTags` (array of `{ Name, Value }`, same character rule, at most 256) |
| attachments | `attachments[]` `{ content, filename, path, content_type, content_id }`, 40 MB per email after Base64 | `attachments[]` `{ filename, content }` (Base64), max 10, no content type | `Content.Simple.Attachments[]` `{ FileName, RawContent (Base64), ContentType, ContentDisposition, ContentId, ... }`, 40 MB per message after Base64 |
| idempotency key | header `Idempotency-Key` (max 256, 24 h) | header `Idempotency-Key` (1 to 256, 24 h) | none |

---

# Differences from design.md

Quoting D21, D24 and "Unverified points". Lines refer to the design text read on 2026-12-12.

## Corrections (the design is wrong or incomplete)

1. Resend status mapping table. Design: "`last_event` (the exact strings are not confirmed)" and "`canceled` | the value for a cancelled email is not confirmed". Fact: the strings are `bounced`, `canceled`, `clicked`, `complained`, `delivered`, `delivery_delayed`, `failed`, `opened`, `queued`, `scheduled`, `sent`, `suppressed` (https://resend.com/docs/dashboard/emails/manage-emails.md, and the `enum` in https://raw.githubusercontent.com/resend/resend-openapi/main/resend.yaml); cancelled is `canceled`. The design's table omits `queued` (a real value for Batch/Broadcast emails) and maps `delivery_delayed` to `queued`; `delivery_delayed` means a temporary delivery problem, not a queue. `last_event` can also be `null` in the OpenAPI.
2. Resend cancel. Design: "`POST /emails/{id}/cancel`; a cancelled email cannot be scheduled again". The second clause is not on the cancel, update or schedule pages I read; mark "not confirmed". (Endpoints are right.)
3. Resend batch. Design note: "Resend's pages now say each batch email can be scheduled on its own; attachments are still refused." Confirmed (batch page lists `scheduled_at` per item and says "The `attachments` field isn't supported yet"). One caveat to add: Resend's OpenAPI file types a batch item as the full send request including `attachments`, so the OpenAPI and the prose disagree; the adapter should follow the prose and refuse attachments. Also the idempotency key for batch is one header for the whole call.
4. useSend scheduling. Design: "yes, limit not confirmed" and Unverified: "the furthest time `scheduledAt` accepts". Fact: no maximum is stated in the OpenAPI, the schema or the docs, and the server computes `delay = max(0, scheduledAt - now)` into a job queue (https://github.com/usesend/useSend/blob/main/apps/web/src/server/service/email-service.ts). So "no limit documented". The value must be ISO 8601 with an offset (`z.string().datetime({ offset: true })`), so a plain `Z`-less local time is refused.
5. useSend attachments. Design: "`attachments` with `filename` and `content`, at most 10; the encoding is not confirmed". Fact: `content` is a Base64 string (SES transport sets `encoding: "base64"`; the Python guide marks the sample `# base64`); there is no content-type field.
6. useSend `update` and `cancel` limits. Not in the design: both only work while the email is `SCHEDULED`; otherwise 400 "Email already processed". Add to the useSend notes so the adapter maps it to `emailOperationFailed`.
7. useSend `get`. Design: "`GET /api/v1/emails/{id}`, read the latest of `emailEvents`". Confirmed, plus: the single-email response has no `latestStatus` and no `scheduledAt` (the list endpoint has both), and the event order is not stated, so the adapter must pick the latest by `createdAt`. The design's status mapping for useSend events is complete: the enum is exactly the 14 listed strings (`SCHEDULED`, `QUEUED`, `SENT`, `DELIVERY_DELAYED`, `BOUNCED`, `REJECTED`, `RENDERING_FAILURE`, `DELIVERED`, `OPENED`, `CLICKED`, `COMPLAINED`, `FAILED`, `CANCELLED`, `SUPPRESSED`).
8. useSend self-hosted path. Design: "inferred from the SDK ... the reference names only the hosted base". Now confirmed from SDK source: base is `${url}/api/v1` where `url` defaults to `https://app.usesend.com` (https://github.com/usesend/useSend/blob/main/packages/sdk/src/usesend.ts); the OpenAPI server is `https://app.usesend.com/api` and paths start `/v1`. The design's `POST {url}/api/v1/emails` is right.
9. Amazon SES signing name. Design: "The signing service name is `ses`, which no page that was read states (not confirmed)". Confirmed from `@aws-sdk/client-sesv2` 3.1189.0 (`defaultSigningName: "ses"`; multi-region endpoints use sigv4a with `signingName: "ses"`). Still not on any AWS doc page.
10. Amazon SES `GetMessageInsights`. Design: "may need Virtual Deliverability Manager (not confirmed)". The API reference page says nothing about VDM. AWS's own blog describes message-level history as part of VDM and "last 30 days"; a third-party emulator PR reports a real 404 without VDM. State it as "reported by AWS blog and a third party, not stated on the API reference". Also the response `Events[].Type` strings are not listed on the page. The design's "no `status` for SES" decision stands.
11. Amazon SES, Headers limit "at most 15": confirmed (`Message.Headers` 0 to 15 items). Design is right here. Extra: header Name max 126, Value max 995. SES attachments are supported only under `Content.Simple`/`Template` (fine for the design).
12. Postmark. Design: "No scheduling and no idempotency key are documented" and Unverified: "whether Postmark has any scheduling or idempotency that its pages do not show". Fact: Postmark's own support article states "Postmark does not currently support an idempotency key feature" (last updated 30 Sep 2025, https://postmarkapp.com/support/article/what-is-an-idempotency-key). Scheduling: no page shows it; not confirmed from a Postmark page that it is absent (only a comparison site says so). Declare `idempotency` false and `schedule` false.
13. Postmark detail the sheet omits. `Tag` (single string, max 1000) exists beside `Metadata`; `get` `Status` values are exactly `Sent`, `Processed`, `Queued`; `MessageEvents[].Type` values are `SubscriptionChanged`, `Delivered`, `Transient`, `Opened`, `LinkClicked`, `Bounced`; outbound details expire after the retention period (45 days default). The 10 MB limit is stated on the send guide, not the API page. A separate Bulk API (`/email/bulk`, one message to many recipients) exists; not a batch.
14. SendGrid `X-Message-ID`. Design: "how the header's id maps to a log id is not confirmed". Fact from an official SendGrid support article: the X-Message-ID is the request-level id and the full message id begins with it, so Activity Feed matches with `msg_id LIKE '<X-Message-ID>%'` (needs the paid Email Activity add-on). The Logs API takes the full `sg_message_id`; how to get it from the header is not documented there. The glossary page says only to store the header for Event Webhook correlation.
15. SendGrid cancel wording. Design: "at least 10 minutes before the time". Fact: "Scheduled sends cancelled less than 10 minutes before the scheduled time are not guaranteed to be cancelled" (a non-guarantee, not a hard refusal). A second trap: only sends created with a `batch_id` can be cancelled or paused, and repeating a cancel is a 400. Also SendGrid statuses for a future `get`: Activity (`processed`, `delivered`, `not_delivered`) or Logs (`processed`, `delivered`, `deferred`, `dropped`, `bounced`, `blocked`).
16. SendGrid idempotency. Design: "No idempotency key is documented." Consistent with what I found (none in the spec or overview); mark "none found".
17. Mailgun reply address. Design: "`h:Reply-To` (not confirmed)". Confirmed by Mailgun's official SDK README ("h:Reply-To to specify Reply-To address", https://github.com/mailgun/mailgun.js) and the Mailgun help centre article (seen only through a search summary, I did not fetch the page myself). The send reference page itself does not mention Reply-To.
18. Mailgun tags. Design: "its limit is 3 on one page and 10 on another". The tagging page says 3 tags per message, ASCII only, 128 characters each. I did not find a page that says 10; use 3 (ASCII, 128 characters).
19. Mailgun scheduling. Design: "up to 3 days ahead, or 7 on some plans". Confirmed, with detail: depends on plan storage (7 or more days of storage allows 7) and on a custom domain `message_ttl`, which overrides.
20. Mailgun lookup. Design: "no lookup by id". Fact: a lookup by message id exists: Logs API `POST /v1/analytics/logs` with filter `message_id`, and the Events API `GET /v3/{domain_name}/events` with the `message-id` filter, which is marked deprecated in favour of Logs. Event data is kept 30 days. The design can still keep `status` off in the first version, but "no lookup by id" is wrong. Event names: `accepted`, `rejected`, `delivered`, `failed`, `opened`, `clicked`, `unsubscribed`, `complained`, `stored`.
21. Mailgun size. Design: "25 MB per message". Confirmed. Also add: send options (`o:`, `h:`, `v:`, `t:`) together are limited to 16 KB.
22. Brevo batch. Design: "`messageVersions` ... up to 1000 versions. Whether a version can carry its own attachments or time is not confirmed." Fact: versions cannot carry their own attachments or `scheduledAt` (the version object has only `to`, `cc`, `bcc`, `replyTo`, `subject`, `htmlContent`, `textContent`, `params`, and a `templateId` when a global one exists). Limits: up to 1000 versions, 2000 total recipients per call, 99 recipients per version, `params` 100 KB each and 1000 KB in all, and 6000 calls an hour. So for RelKit: `batch: { max: 1000, attachments: false, schedule: false }` (and each version can have one recipient only if `cc`/`bcc` are kept at 1, to stay under 2000 recipients). Also `tags` and `headers` are not per version.
23. Brevo scheduling. Design: "`scheduledAt`, ISO 8601 in UTC, at most 72 hours ahead". The 72 hours is on the schedule guide; the reference page says only "delayed by up to 5 minutes". Format is `YYYY-MM-DDTHH:mm:ss.SSSZ`. Also the scheduled-send response (202) body is not documented on the reference; the guide shows a `batchId` but not the 202 body.
24. Brevo idempotency. Design: "`idempotencyKey` inside `headers`, kept 30 minutes, documented for batches only". Confirmed as written. Addition: the key must be a UUID, a duplicate within the TTL returns a `duplicate_parameter` error (guide) and the single-send reference gives `IdempotencyKey` as an example of a `headers` entry, so it very likely works for a single send; no page states it in words. Mark "partly confirmed". It sits in the JSON body `headers`, not an HTTP header, and the casing differs between pages.
25. Brevo `get` (sent) statuses. Design: "event names are free text". The per-message events have `name` and `time` only; the sample names are `sent`, `delivered`, `opened`. The aggregate event report has a closed list (`bounces`, `hardBounces`, `softBounces`, `delivered`, `spam`, `requests`, `opened`, `clicks`, `invalid`, `deferred`, `blocked`, `unsubscribed`, `error`, `loadedByProxy`) usable with a `messageId` filter, which is a better source for a status mapping. Scheduled lookup values: `processed`, `inProgress`, `queued`.
26. Brevo attachment limits. Design: "not confirmed". Still not confirmed from a Brevo page I could read (developers.brevo.com gives none). The Brevo help-center article reportedly says 20 MB total per transactional email and under 4 MB per attachment, and 99 recipients when attaching; it returned 403 so I saw it only via a search summary. Marketing pages reportedly say 25 MB.
27. Brevo `replyTo` and `sender`. Design: "`sender`, `to`, `cc` and `bcc` as lists of `{ email, name }`, `replyTo`". Correction: `sender` and `replyTo` are single objects `{ email, name }` (not lists); `to`, `cc`, `bcc` are lists. Names are at most 70 characters.
28. Brevo cancel id. Design: "`DELETE /v3/smtp/email/{messageId}`, with the id's angle brackets". Also accepts a batchId UUIDv4. The id is "enclosed in angle brackets with @ sign". Confirmed.

## Confirmed as the design wrote it (no change)

- Resend: endpoints (`POST /emails`, `/emails/batch`, `GET`, `PATCH`, `POST .../cancel`), `scheduled_at`, 30 days, `Idempotency-Key` 256 characters and 24 hours, 409 on a body change, 10 requests a second, User-Agent 403, `to` max 50, tags rules, 40 MB attachments after Base64, `headers` object, `reply_to`.
- useSend: `emailId` as the returned id, `Idempotency-Key` 1 to 256 characters and 24 hours, batch `max` 100 with per-item attachments and `scheduledAt`, `attachments` max 10, no tags, `replyTo`, `headers` as strings, `PATCH` with `scheduledAt`, `POST .../cancel`.
- SES: `POST /v2/email/outbound-emails`, field names, 50 recipients in all, 40 MB after Base64, `EmailTags` rules, 7-bit ASCII subject needing RFC 2047, sandbox 200 a day and 1 a second, no scheduling and no idempotency, `GetMessageInsights` once a second.
- SendGrid: `send_at` 72 hours, 30 MB, 202 with no body, `batch_id` creation and cancel call, no update, personalizations share one body.
- Mailgun: `o:deliverytime` RFC 2822, `DELETE /v3/{domain}/envelopes` removes all scheduled mail, multipart form, no idempotency key found.
- Postmark: `/email`, `/email/batch` with 500 messages and 50 MB, 10 MB per message, metadata limits (10 fields, 20-character name, 80-character value), `POSTMARK_API_TEST`.

## Points the spike could not close (state as "not confirmed")

- Resend: "a cancelled email cannot be scheduled again".
- useSend: furthest `scheduledAt` (no limit documented), rate limits, attachment size.
- Amazon SES: whether `GetMessageInsights` needs VDM, per an AWS page; the `Insights.Events.Type` value list.
- Postmark: that scheduling is absent, per a Postmark page.
- SendGrid: which add-on or plan the Email Logs API needs; how the header id maps to `sg_message_id` beyond the prefix rule of the Activity Feed article.
- Mailgun: the EU host and the "10 tags" statement.
- Brevo: attachment size limits from a readable page; body of the 202 response; whether idempotency is stated for a single send.
- Takumi: whether `@page` works in 0.22.2, whether `tw` type-checks under strict `react-jsx`, and whether `dark:` applies to PDF output (docs and types say it does not unless a colour scheme is set).

# Unverified-points list in design.md: items closed by this research

- "useSend's request body fields": closed except the furthest `scheduledAt` (no limit documented). Encoding = Base64; self-hosted path = `{url}/api/v1`.
- "Provider facts of D24": Resend `last_event` and `canceled` closed; SES signing name closed (`ses`), VDM partly; Mailgun reply address (`h:Reply-To`) and tag limit (3, 128 characters) closed; SendGrid header mapping partly closed (prefix rule from an official support article); Brevo batch items closed (no per-version attachments or `scheduledAt`), attachment limits not closed, idempotency partly closed; Postmark idempotency closed (none), scheduling not shown on any page.
- "Takumi's full render() option list": closed (section B2).
- "Whether Takumi honours CSS variables or dark: variants": closed (section B3).
- "pdfcn's theming API": closed (section B4).
- "pdfcn's licence file": closed, MIT (section B5).
- "Fonts and images in a PDF" (task 1.12) partly closed: only built-in font is Geist (Latin); fonts via `fonts` array; images via `images` bytes; uncovered characters fail by default.
- "Whether copied pdfcn files can import primitives from `relkit/pdfs`": source inspection says only `page-number.tsx` imports an engine package; the primitives file is engine-free (not run).
