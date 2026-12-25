# Adapter sheet: Novu

Status: prepared, not built. The push contract cannot carry Novu yet: see "Contract additions". Build it
from this sheet and `templates/push-provider-starter`, following the guide "Author a push adapter". When
the adapter ships, delete this sheet: its facts move into the adapter's tests and its documentation page.

## Names

| Item                     | Value                                                                     |
| ------------------------ | ------------------------------------------------------------------------- |
| Package                  | `@relkit/novu`                                                            |
| Factory                  | `novu()`                                                                  |
| Adapter id               | `novu`                                                                    |
| Variables                | `NOVU_SECRET_KEY` (secret)                                                |
| Option for each variable | `secretKey`, a secret environment binding                                 |
| Other options            | `region` (`"us"` or `"eu"`), `appUrl`, `timeout`, `groupPrefix`           |
| `provider` fields        | `payload`, `overrides`; the adapter owns `name`, `to` and `transactionId` |

## Contract additions

Novu is a workflow service. It holds the text, the devices and the user's choices, which RelKit's contract
gives to RelKit. Two additions come first, each declared as data like the other abilities.

| Addition                          | Why                                                                                                                                                                                                                                       |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A template the provider holds     | A trigger names a workflow, and the workflow writes the whole text. RelKit would send the input as `payload` and the workflow's name in place of `title` and `body`. Only the push step's `overrides` can set a title, per push provider. |
| `user` targets with a device list | Novu sends to a subscriber, and reaches a phone through device tokens stored on that subscriber. RelKit has the tokens. A `user` target carries none today, and no change tells the provider about a new or removed device.               |

## What competes with RelKit

- **Inbox.** Novu has its own, filled by a workflow's in-app step. With both, a user has two lists and two
  unread counts. A workflow used through RelKit has a push step alone.
- **Preferences.** Novu decides by the subscriber's preferences whether a step runs, and RelKit by its own.
  A push can be off in one and on in the other, and RelKit shows `sent`. A workflow marked critical ignores
  Novu's preferences: use it, so that RelKit's are the only ones.
- **Dead devices.** The answer to a trigger never names one, so `gone` can never be returned. Novu removes a
  dead token itself for Firebase, APNs and Expo, and tells of it only by its `message.failed` webhook. RelKit
  keeps the device until its own limits drop it.

## Endpoint and authentication

- `POST https://api.novu.co/v1/events/trigger`, JSON. In the EU region: `https://eu.api.novu.co`.
- Header `Authorization: ApiKey <key>`.
- The answer is 201 with `{ acknowledged, status, transactionId, error }`, not wrapped in `data`.

## Fields of send

| RelKit field                    | Novu field                                                                                            |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| the notification's name         | `name`, the workflow's identifier. Needs the first addition.                                          |
| a user                          | `to`, the subscriber ID                                                                               |
| a group                         | `to: { type: "Topic", topicKey }`, under the prefix                                                   |
| `title`, `body`                 | `payload`, for the workflow's text; or `overrides.steps.<step>.providers.<provider>` for one provider |
| `url`, `imageUrl`, `data`       | `payload`                                                                                             |
| `urgency`, `collapseKey`, `ttl` | none of its own; per push provider under `overrides`                                                  |
| the idempotency key             | `transactionId`                                                                                       |
| `localized`                     | none: Novu picks the translation by the subscriber's locale when the step runs                        |
| ID returned                     | `transactionId`                                                                                       |

| Answer                                                                                                                                             | Outcome                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 201 with `status: "processed"`                                                                                                                     | `accepted`                    |
| 201 with `error`, `trigger_not_active`, `no_workflow_steps_defined`, `no_workflow_active_steps_defined`, `no_tenant_found` or `invalid_recipients` | `refused`, scope `message`    |
| 401, or 403 about the key                                                                                                                          | `refused`, scope `connection` |
| 400, 404, 413, 422                                                                                                                                 | `refused`, scope `message`    |
| 409, 429 (`Retry-After`), 5xx, no answer                                                                                                           | `retry`                       |

## Capabilities

| Capability  | Declared                | Endpoint                                                                                                          |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `targets`   | `"user"`                | the trigger                                                                                                       |
| `audiences` | yes                     | a topic in `to`                                                                                                   |
| `groups`    | yes                     | `POST` and `DELETE /v2/topics/{topicKey}/subscriptions`; the topic is created by itself. Read the error per item. |
| `languages` | no                      | none                                                                                                              |
| `cancel`    | yes, before a step runs | `DELETE /v1/events/trigger/{transactionId}`: active and waiting workflows, digests and delays                     |
| `forget`    | yes                     | `DELETE /v2/subscribers/{subscriberId}`: messages, preferences and topic subscriptions                            |
| `identity`  | no                      | none: the devices come from RelKit                                                                                |

Devices, with the second addition: `PUT /v1/subscribers/{subscriberId}/credentials` with `providerId` and
`credentials.deviceTokens` replaces the list, `PATCH` adds to it.

## Limits

- 100 recipients per trigger, 100 subscribers per topic call, 100 device tokens per subscriber.

## Known traps

- A 201 can hold a failure. Read `status`, not only the HTTP status.
- `PUT` on the credentials replaces every token. Two devices registered at once can lose one: send the whole
  list from RelKit each time.
- The `Idempotency-Key` header is switched on by Novu's support, for `POST` and `PATCH`, for 24 hours. Do not
  count on it.
- A subscriber has to exist before it joins a topic: the answer has `SUBSCRIBER_NOT_FOUND` for that item.

## Sources

All read on 25 December 2026.

- Trigger: https://docs.novu.co/api-reference/events/trigger-event.md
- Cancel: https://docs.novu.co/api-reference/events/cancel-triggered-event.md
- Topics: https://docs.novu.co/api-reference/topics/create-topic-subscriptions.md,
  https://docs.novu.co/api-reference/topics/delete-topic-subscriptions.md
- Subscribers: https://docs.novu.co/api-reference/subscribers/delete-a-subscriber.md,
  https://docs.novu.co/api-reference/subscribers/update-provider-credentials.md
- Idempotency: https://docs.novu.co/api-reference/idempotency.md
- Push, overrides and dead tokens: https://docs.novu.co/platform/integrations/push.md,
  https://docs.novu.co/platform/integrations/trigger-overrides.md
- Translations: https://docs.novu.co/platform/workflow/advanced-features/translations.md
- Preferences: https://docs.novu.co/platform/concepts/preferences.md
- Limits: https://docs.novu.co/platform/developer/limits.md

## Acceptance checks

- The push conformance suite, with every capability above declared.
- A 201 with each `status` above, a workflow that is not active, and a 429 with `Retry-After`.
- A device added and removed at RelKit reaches the subscriber's token list.
- No reason, error or log holds the key, a token or the payload.
- The page says that Novu's inbox and preferences stay unused, and that no push ends as `skipped` for a dead
  device.
