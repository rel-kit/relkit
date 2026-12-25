# Design

## Context

See `proposal.md` for the motivation. This design starts from the owner's plan (revision 2, 12 December 2026) and from a reading of the branch `add-exported-services` on 20 December 2026. Nothing was run: every
statement about RelKit is from its source, and the points that need a run are in phase 0.

What exists today and shapes the approach:

- **Emails are the pattern for a sending descriptor.** `defineEmail` is found by call and suffix, listed
  in `Relkit.Names`, reached through `dependencies.emails`, and bound to an entry of `providers.email`.
  Dozens of files know the kind `email`; a new kind touches most of the same ones, less the templates.
- **`importService` is the pattern for a service the application did not write.** It instantiates
  descriptors under the folder's name, adds prefixed entities to the application's migrations, lets only
  its own members write them, and puts members in the graph and the registry. It accepts only a built
  export: one with a contract and attached members (`services/export-members.ts`).
- **Transactions.** Each function call is one transaction per database, and a nested call joins through a
  savepoint. An event or a job trigger inside it is held until commit and then sent at most once. A channel
  event is not: it leaves at once, also when the call rolls back later. A task body has no such
  transaction, and a task cannot list `functions`.
- **Jobs.** They need Postgres or a job service. The generated worker settles at most one run per jobs
  runtime per pass, once a second in production. Only Postgres honours `delay`: Inngest throws and
  Trigger.dev ignores it.
- **The client** has no user ID. `ClientApi` is an empty interface in the library and is filled by
  `relkit client pull` in the application. `useChannel` subscribes whenever the client is ready.

### What the review changed in the plan

| The plan says                                                             | The source says                                                              | This change                                                                            |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| No email or outbound provider exists                                      | Emails shipped on 13 December, with three adapters and a local outbox        | Follow their shape: contract, capabilities as data, conformance suite, starter, outbox |
| `providers: { push: fcm() }`                                              | `providers` is grouped by category, and the flat form is deprecated          | `providers: { push: { default: fcm() } }`                                              |
| Descriptors are imported into `dependencies`; default exports; dotted IDs | Names are strings, exports are named, an `id` is one optional word           | `dependencies: { notifications: ["orders.orderShipped"] }`                             |
| `defineNotificationsService` modelled on Better Auth                      | Better Auth is wired by name in about thirty places                          | A built export mounted through the import path (D2)                                    |
| `relkit notifications generate` writes `notifications.entities.ts`        | Imported entities join the diff under a prefix, with no file                 | No generate command; `relkit db migrate create` (D3)                                   |
| `notifications` must become a reserved name                               | The folder decides an import's name, and its tables are prefixed with it     | Nothing is reserved; any folder works (D2)                                             |
| A delivery job; delays are unresolved per job provider                    | One run a second, and delays work on Postgres only                           | A worker over the delivery table; no job service needed (D8)                           |
| `idempotencyKey` is unique on its own                                     | One key for two recipients or two notifications would collide                | Unique per notification, user and key (D6)                                             |
| Keep `sessionId` on the device and watch sign-out                         | No hook on session deletion exists, and an expired session is not a sign-out | The device can be removed by its secret installation ID without a session (D10)        |
| `useNotifications()` reads `api.notifications` inside the library         | `api.notifications` does not type-check there                                | The application passes `api.notifications` (D13)                                       |
| `useChannel` with `userId: ""` until the count arrives                    | It would subscribe to the partition `""` and be refused                      | `useChannel` gains `enabled` (D13)                                                     |
| `useInfiniteRoute` pages the inbox                                        | Its cache key has no input                                                   | Fix the key (D13)                                                                      |
| Expo and React Native client halves                                       | Mutations and sockets without an `Origin` are refused in production          | Web only (D15)                                                                         |
| `via: ["push", "other"]` with failover                                    | Features select one entry by `connection` everywhere                         | `push: { connection }`; no failover                                                    |
| `kind: "marketing"` on the descriptor and on the category                 | Two places for one fact can disagree                                         | `preference: "optIn"` on the notification; no categories (D5)                          |
| Templates hosted by the provider, `user` targets with device lists        | Only Novu needs both                                                         | Left out with Novu; its sheet records them (D11)                                       |
| A per-send row count of 1,000 recipients loops over `send`                | The logistics application notifies several users in one step                 | `to` takes a list of up to 500 users (D6)                                              |
| `data` is any JSON, stringified for FCM                                   | Clients would have to parse some values and not others                       | `data` is strings (D4)                                                                 |
| Nothing local may stand in, so dev needs real keys                        | Emails got an exception                                                      | A push outbox, decided by the owner (D12)                                              |

Corrections to the plan's provider facts, checked against the providers' pages on 20 December 2026:

- Google's JWT exchange is as the plan writes it: `iss`, `scope`, `aud`, `iat`, `exp`, RS256, at most one
  hour.
- FCM deprecates `token` for `fid`. It also points to `android_v2`, which is a preview, has no `priority`
  and cannot be sent beside `android`; `android` is not deprecated, and the adapter uses it.
- The error statuses are 404 `UNREGISTERED`, 429 `QUOTA_EXCEEDED`, 403 `SENDER_ID_MISMATCH` and 401
  `THIRD_PARTY_AUTH_ERROR`. The code is in the body's `error.details`, in the entry of the type
  `google.firebase.fcm.v1.FcmError`, as `errorCode`.
- OneSignal's reference gives two answers with the status 200: an `id`, or an empty `id` with `errors`
  when nobody was subscribed. Its guide leaves `id` out in that case. The adapter reads a missing and an
  empty `id` the same. `ttl` is 0 to 2,419,200 seconds and three days by default; `idempotency_key` is a
  UUID that OneSignal keeps for 30 days.
- Novu's answer is not wrapped in `data`.

Read for the provider review on 22 December 2026:

- FCM's message goes to one of `token`, `fid`, `topic` and `condition`. A topic message may hold 2,048
  bytes, half of the others.
- FCM has a v1 call for topic subscriptions: `POST …/registrations/{id}/topicSubscriptions?topicName=…`
  and `DELETE …/topicSubscriptions/{topic}`, one registration per request. 409 means the subscription
  exists. No page says what 404 means there, so only the code `UNREGISTERED` ends a device. It needs the role `roles/firebasecloudmessaging.admin`,
  which a service account that may only send lacks. A subscription does not follow a new FID or token,
  and the page has no call by which a web client subscribes itself. Any client can subscribe to a topic
  once it exists. The Instance ID endpoints end on 29 September 2027.
- OneSignal's request picks its receivers in one way of four: `include_aliases` (up to 20,000 users),
  `include_subscription_ids` (up to 20,000), `included_segments` with `excluded_segments`, or `filters`
  (up to 200 entries). `contents` needs the key `en`, and `headings` the same languages as `contents`.
- OneSignal's identity verification takes an ES256 token with the app ID as `iss`, `exp` at most one hour
  ahead and the user as `identity.external_id`. The key pair is made in the dashboard. Its Web SDK takes
  the token in `login(externalId, token)` from version 160900 and asks for a new one with the event
  `userJwtInvalidated`. The switch that makes OneSignal check tokens is in the dashboard and is for the
  whole app. With it on, the user endpoints take the token and refuse the app key, a visitor who is not
  signed in gets no subscription, and `logout()` turns the browser's subscription off. The cross-platform
  SDKs cannot send a token yet.
- OneSignal's update-user call sets `properties.tags` and `properties.language` and answers 202.
- OneSignal caps the tags of one user by plan, and its page gives no number. A user at the cap takes no
  new tag until one is removed. Eleven tag keys are reserved, among them `user`, `app`, `message` and
  `notification`. Its create-user call makes a user from an external ID and tags with no subscription,
  and a subscription can be tied to that user later.

Task 0.5 read both providers' pages again on 24 December 2026, without a key. What it settled, and the rule
where the pages are silent:

| Point                                   | What the pages say                                                                                                                                                                                      | The rule                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Firebase in the browser                 | `register()` came with `firebase` 12.14.0 and gives a FID; `getToken` is obsolete, and one page may not use both ([migration](https://firebase.google.com/docs/cloud-messaging/migrate/tokens-to-fids)) | `fcmWeb()` uses `register()`, reports a `fid`, and its peer is `firebase >=12.14.0`                                             |
| A link in a web push                    | `fcm_options.link` must be `https:` ([reference](https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages))                                                                             | Set for an `https:` address only; `data.url` is always set                                                                      |
| A topic call without the permission     | Silent                                                                                                                                                                                                  | A 403 without an FCM code is `refused`, scope `message`, and names the role                                                     |
| A topic call for a dead registration    | Silent                                                                                                                                                                                                  | `gone` only with the code `UNREGISTERED`; any other 404 is `refused`, scope `message`, and the next push finds the dead address |
| Leaving a topic twice                   | `allowMissing=true` makes the delete succeed ([topics](https://firebase.google.com/docs/cloud-messaging/manage-topics))                                                                                 | A `leave` always sends it                                                                                                       |
| A wrong OneSignal app key               | 403, which is also the answer to a field the plan lacks ([send](https://documentation.onesignal.com/reference/push-notification.md))                                                                    | 401 and a 403 of the key check are scope `connection`; a 403 that names the plan is scope `message`; any other is `retry`       |
| `template_id` with `contents`           | `contents` and `headings` win ([templates](https://documentation.onesignal.com/docs/en/templates.md))                                                                                                   | The adapter leaves both out beside a `template_id`, as D21 says                                                                 |
| Removing a tag                          | An empty string, on older pages only                                                                                                                                                                    | Send `""`; a group filters on the value `1`, so an empty tag never matches                                                      |
| The app key on user endpoints           | Refused only while verification is on ([verification](https://documentation.onesignal.com/docs/en/identity-verification.md)); silent on a token while it is off                                         | The token first, then the app key once (D25)                                                                                    |
| A tag for a user OneSignal may not know | Silent on update-user for an unknown ID and on whether create-user merges tags                                                                                                                          | A `join` updates the tag; a 404 creates the user with it. A 202 or a 409 to that is `retry`, so the next update sets the tag    |
| Characters and length of a tag key      | Silent                                                                                                                                                                                                  | A key outside `A-Z a-z 0-9 _` or over 64 characters is made readable and unique (D14)                                           |

### What the owner's review changed

The owner read the first draft of this change on 22 December 2026 and found its API hard to follow. The
source forced none of these points; each makes the first notification smaller.

- **Categories are gone.** They had to be learned and declared before the first send, and named again on
  every notification. A user now chooses per notification (D5).
- **The service needs no option** (D2).
- **One `send`.** `to` is a user ID or a list of them, as an email's `to` is an address or a list.
  `sendMany` and the wrappers `{ userId }` and `{ userIds }` are gone (D6).
- **One word for the inbox.** The channel was `inApp` while the service, its functions and the test helper
  said inbox. It is `inbox` everywhere.

Four points were weighed against a shorter form and kept, each because it is what an application already
writes for emails and imports:

- `providers: { push: { default: fcm() } }`, not one adapter under `providers.notifications`. A bare adapter
  beside a category fails with `RELKIT_PROVIDER_CATEGORY` today, and a second provider is a second key.
- The service file. Without it the name `notifications` would be reserved, and the logistics application
  has a service of that name.
- `context.notifications.<service>.<word>.send(…)`, not `send("<word>", …)` on the service. Emails, PDFs,
  jobs, events, channels and caches are all called this way.
- A notification's file is in the service that owns it, as an email's is. The notifications service is the
  inbox only.

### What the provider review changed

The owner asked on 22 December 2026 that the change be read against the whole of the FCM and OneSignal
APIs, and that what it could not reach be added. The first draft reached one request of each: a title, a
body, a link and data, to one device or one user. Each row is an addition of its own, and none
changes the first notification of D4. The owner kept all seven on the same day.

| The providers offer                                                                                                                       | The first draft                                     | Now                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------- |
| Every field of a send: Android channels, sounds, badges, buttons, icons, iOS interruption levels, hosted templates, a send time, throttle | `provider` existed; nothing said what it took       | `provider` is the provider's own request, in its field names (D21)          |
| A send to many at once: FCM topics and conditions; OneSignal segments, filters, alias lists and subscription IDs                          | Left out                                            | A broadcast, to the provider's own audience (D22)                           |
| Groups: FCM topic subscriptions, which a web page cannot make itself; OneSignal tags                                                      | Left out                                            | `addToGroup` and `removeFromGroup`; RelKit keeps the provider in step (D23) |
| A text per language, picked by the provider                                                                                               | One language per send                               | Every locale goes to an adapter that declares `languages` (D24)             |
| OneSignal identity verification                                                                                                           | Not used: the browser signed in with a bare user ID | A signed token, needed where the entry sends (D25)                          |
| Stopping a message; deleting a user                                                                                                       | Neither                                             | `cancel` on the notification and `removeUser` on the service (D26)          |
| A message that arrives while the page is open                                                                                             | Only through the inbox's channel                    | `usePush` takes `onMessage` (D13)                                           |

D27 lists what RelKit leaves to the provider's own API, and why.

A second reading of groups on the same day found three gaps, and the owner asked for all three fixes
(D23). A group's name at the provider gets the entry's prefix. `onesignal()` creates a user that OneSignal
does not know yet. A call that failed for good is logged, which is how production sees a `join` that
OneSignal refused at its cap on tags.

**One row is a security fix.** OneSignal decides in the browser which user a subscription belongs to, and
without identity verification it believes whatever user ID the page gives it. The first draft's
`oneSignalWeb()` gave it the ID alone. Anybody who knew or guessed another user's ID could make that call
in their own browser and receive that user's pushes. D25 closes it. The FCM path never had the hole,
because `registerDevice` takes the user from the session.

## Goals / Non-Goals

**Goals**

- One typed file says what a notification is; one line sends it, from any handler.
- The inbox works with the database and Redis the application already has, and no account.
- Push is an addition: the same `send`, one `providers` entry, no job service.
- A stored notification is never lost between the database and the provider, and is never stored twice for
  one key.
- The compiler learns one descriptor kind and no second Better Auth.
- What a provider's send can do, and whom it can reach, is reachable from the notification in the
  provider's own names.

**Non-Goals**

- Exactly-once push. No provider offers it on every path; see D8.
- A report that a push was delivered or seen on a device. A provider says "accepted" and no more. Its
  message ID is kept on the delivery, for the provider's own reports.
- An audience engine, campaigns or a scheduler of RelKit's own. A provider's segments, filters, send times
  and throttles are reached as the provider has them (D21, D22); RelKit builds none.
- Replacing emails. A handler that wants both calls both.

## Decisions

### D1. Two layers: a Core kind and a built-in service, both in `relkit`

`defineNotification` is a descriptor kind, so the compiler, the registry and the context know it. The
inbox, devices, preferences and deliveries are state, and state belongs to a service with entities. Both
live in `relkit`, as the owner decided on 20 December 2026. A separate `@relkit/notifications` package was
the alternative; it would have needed the same Core kind and an install.

Entries of `relkit`:

| Entry                           | Holds                                                              |
| ------------------------------- | ------------------------------------------------------------------ |
| `relkit/notifications`          | `defineNotification`, `defineNotificationsService` and their types |
| `relkit/notifications/provider` | the push adapter contract; loads nothing of the service            |

### D2. The built-in service is a built export, mounted through the import path

The service's source is an ordinary exported service inside `packages/relkit`: functions, five entities, a
channel, props for the options. Its source gives the export its contract and its members
with the calls that `relkit build` appends to a package's `export.ts`, so the build of `relkit` needs no
step of its own. `defineNotificationsService(options)` calls the same internals as
`importService` and returns the same kind of descriptor, with its own option type.

```ts
// src/services/notifications/service.ts
import { defineNotificationsService } from "relkit/notifications";

export const notifications = defineNotificationsService();
```

That is the whole file. No option is required, and it does not list the application's notifications:
RelKit finds the `*.notification.ts` files itself, as it finds emails. The service is the inbox. The options,
each shown with its default:

```ts
export const notifications = defineNotificationsService({
  inbox: { live: true, retention: "90 days" },
  devices: { staleAfter: "270 days" },
  defaultLocale: "en",
  locales: ["en"], // D24
  userId: (session) => session.user.id,
});
```

`database` is the sixth. It is chosen as an import's is, so only an application with more than one database
entry names it. What follows from mounting the service this way:

- The folder names the service: `src/services/alerts/service.ts` gives `alerts.listInbox` and the tables
  `alerts_*`. The examples use `notifications`.
- The compiler finds the service by its call, as it finds `importService`. Places that match that name in
  source text (`ast-prefilter-scan.ts`, `source-facts-factory.ts`, `migrate-imports.ts` and the others
  task 0.1 lists) read one shared list of mounting calls instead.
- Two options are not plain props. `inbox.live: false` leaves the channel out of the members and
  out of the `dependencies` of the functions that publish on it, and `userId` is a function; the service keeps both beside the import's state.
- One application has at most one such service. `defineNotification` without one fails with
  `RELKIT_NOTIFICATION_SERVICE_MISSING`; a second fails with `RELKIT_NOTIFICATION_SERVICE_DUPLICATE`.
- `relkit service info`, `--update` and `diff` are about packages and do not list it.

The spike mounted such a service on three databases, so no fallback is needed.

### D3. Five tables, under the service's prefix

They join the application's database service and its migrations: `relkit db migrate create`, then
`relkit db migrate up`. No file is generated. `relkit check` reports a pending migration as it does for an
import.

| Entity       | Holds                                                                                                                                      | Keys                                                                           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `Item`       | user, notification name, title, body, url, data, idempotency key, `inbox`, created, seen, read and archived times                          | unique (notification, user, key); index (user, `inbox`, archived, created, id) |
| `Delivery`   | kind, item, user, device or none, connection, target, rendered message, state, attempts, next time, expiry, lease, provider ID, last error | index (state, next time); index (item)                                         |
| `Device`     | installation ID, user, adapter, platform, address, address hash, locale, last seen                                                         | unique (installation); unique (address hash); index (user)                     |
| `Preference` | user, notification name, channel, on or off                                                                                                | unique (user, notification, channel)                                           |
| `Membership` | user, group, created                                                                                                                       | unique (user, group); index (group)                                            |

- Every send writes an `Item`, also for a push-only notification, whose `inbox` is false. The item is what
  the idempotency key protects and what a push points at.
- A `Delivery` is one call to a provider. Its kind is `push`, or one of the four calls that keep a provider
  in step with RelKit: `join` and `leave` (D23), `forget` and `cancel` (D26). Those four have no item.
  `target` holds what a call needs when its row may be gone by then: an audience (D22), an address and a
  group, a user to forget, or the provider's ID of the message to stop.
- A broadcast's item (D22) has an empty user, not a missing one. The three databases treat missing values
  in a unique key as different, and the idempotency key has to hold.
- `Membership` says which users are in which group (D23).
- The address is kept as text with a SHA-256 hash for the unique key. A unique index on the address itself
  is too long for MySQL.
- User IDs, notification names, idempotency keys, installation IDs, groups and address hashes are compared
  exactly on every database. MySQL's default collation takes `Ada` for `ada`, so these columns carry
  `utf8mb4_0900_bin` there, through a field setting that is internal to RelKit. An application's own columns
  keep the database's collation.
- The rendered message leaves the `Delivery` row when it reaches a final state.
- Supported drivers are Postgres, MySQL and SQLite. MongoDB needs other entities and has no savepoints;
  it fails with `RELKIT_NOTIFICATION_DATABASE`.
- The application reads the tables and cannot write them, as with any import.

### D4. `defineNotification`

```ts
// src/services/orders/notifications/order-shipped.notification.ts
export const orderShipped = defineNotification({
  input: z.object({ orderId: z.string(), carrier: z.string() }),
  content: ({ orderId, carrier }) => ({
    title: "Your order is on its way",
    body: `Order ${orderId} left with ${carrier}.`,
    url: `/orders/${orderId}`,
  }),
});
```

That is a whole notification, and it reaches the inbox. Everything else is an addition:

```ts
export const orderShipped = defineNotification({
  input: z.object({ orderId: z.string(), carrier: z.string() }),
  content: ({ orderId, carrier }, { locale, channel }) => ({
    title: "Your order is on its way",
    body: channel === "push" ? `With ${carrier}` : `Order ${orderId} left with ${carrier}.`,
    url: `/orders/${orderId}`,
    data: { orderId },
  }),
  channels: { push: { after: "2 minutes", unless: "seen" } },
  urgency: "active",
  examples: { dhl: { orderId: "ord_1042", carrier: "DHL" } },
});
```

- `input` and `content` are required.
- `channels` has two keys, each with its own default. `inbox` is on unless it is `false`. `push` is off
  unless it is `true` or an object: a push is asked for, never a surprise. At least one is on, so
  `channels: { push: true }` reaches both and `channels: { inbox: false, push: true }` is a push alone.
- `channels.push` as an object takes `connection`, `after`, `unless` (`"seen"` or `"read"`), `ttl` (default
  `"1 day"`), `collapseKey` (a function of the input) and `provider` (the provider's own request fields,
  typed by the selected adapter; D21).
- `broadcast: true` makes the notification one push to the provider's own audience, and nothing else
  (D22).
- `after` and `ttl` are RelKit's durations (`"2 minutes"`). `unless` needs the inbox on, because it reads
  the inbox row; without it the check fails.
- `preference` says who may turn the notification off (D5).
- `title` and `description`, which every descriptor takes, name the notification where a user chooses
  (D5).
- `content` is synchronous and pure: it runs at send time, once per channel and locale. It returns `title`
  and optionally `body`, `url`, `imageUrl` and `data`. `data` holds strings only.
- `url` is a path beginning with one `/`, or an `https:` address. Anything else fails the send with
  `RELKIT_NOTIFICATION_CONTENT`, since clients put it in a link.
- `urgency` is `"passive"`, `"active"` (default) or `"timeSensitive"`. The plan's `critical` needs an
  entitlement from Apple and is left out.
- `sensitiveFields` hides input fields in traces and the Inspector, as in `defineEvent`.
- The plan's `version` is dropped, because nothing durable is keyed by it, and so is `onUndelivered`.

A notification is not a member of `defineService`, like an email. Another service can send it under the
rule emails have.

### D5. A user chooses per notification; there are no categories

The plan grouped notifications into categories that the service declared, and a user chose per category.
Every notification then had to name one, and every application had to declare the list before its first
send. The owner dropped them on 22 December 2026. The unit a user chooses is the notification itself.

```ts
preference: "required", // the user cannot turn it off: a changed password
preference: "optIn", // push stays off until the user turns it on: offers
```

- Without `preference`, both channels are on and the user can turn each off.
- `"required"` ignores choices, and `setPreference` refuses to change it.
- `"optIn"` has push off until the user turns it on; its inbox follows the first rule. With push off, or
  with `urgency: "timeSensitive"`, it fails the check with `RELKIT_NOTIFICATION_PREFERENCE`. The
  documentation says that this records a choice and is not legal advice on consent.
- A choice is stored per user, notification name and channel. Two notifications of one service are chosen
  apart, which a choice per service folder could not do.
- `getPreferences` returns one entry per notification: its name, its `title` and `description` when the
  descriptor has them, each channel's state and whether the user can change it. An application with more
  than one language shows its own text by the name, and one that hides some notifications from some users
  filters the list.
- One switch for several notifications is not in this change. It can be added as one optional field that
  leaves stored choices as they are (D20).

### D6. `send`

```ts
const receipt = await context.notifications.orders.orderShipped.send({
  to: order.customerId,
  input: { orderId: order.id, carrier: "DHL" },
  idempotencyKey: `shipped/${order.id}`, // optional
  locale: "ar", // optional
});
// { id, duplicate, channels: { inbox: "stored" | "off", push: "queued" | "off" | "noDevice" } }

const receipts = await context.notifications.trips.statusChanged.send({
  to: [requestedBy, driverId], // up to 500; repeats are removed
  input: { tripId, status },
  idempotencyKey: context.trigger.event.instanceId,
}); // one receipt per user, in order
```

`to` is a user ID or a list of them, as an email's `to` is an address or a list. One ID gives one receipt
and a list gives a list. The call has the shape of an email's `send`, so a handler that sends both reads
the same twice. The recipient is always written out and never taken from the session.

A broadcast takes an audience instead, `to: { group }` or `to: { provider }` (D22, D23), and gives one
receipt. The client's second call is `cancel(id)`, which takes a notification back (D26).

Steps: validate the input; read preferences and devices; render; write the items and deliveries; publish
`created` on the channel. Core's client does the first and the third, and calls the service's private
function `accept` as `system`, so no session is needed and no access rule of the application applies.

- **Transaction.** `accept` runs in `database.transaction`. Called from a function on the same database
  service it joins the caller's: if the handler fails, nothing was sent. From a task,
  middleware or a raw route, or with the service on another database, it commits on its own.
- **Idempotency.** The key is unique per notification and user. A repeat returns the first receipt's `id`
  with `duplicate: true` and sends nothing. In an event function the event's `instanceId` is the natural
  key. Without a key every call is a new notification.
- **Length.** A user ID or a key of more than 255 characters fails with `RELKIT_NOTIFICATION_TOO_LONG` before
  anything is written, the same on every database. The message names the option and not the value.
- **Several users.** A list holds 1 to 500 IDs and is stored whole or not at all. A list outside that
  range fails with `RELKIT_NOTIFICATION_RECIPIENTS` before anything is written.
- **`queued` means stored.** It does not mean a provider has seen it.
- **Size.** A push whose title, body, url, data and provider options (D21) pass 3,000 bytes fails the send
  with `RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE` before anything is written. FCM's limit is 4,096 bytes with
  the adapter's own fields. A broadcast has the adapter's limit for an audience (D22).
- **Locale** is the call's, else the device's for a push, else the user's last seen device's, else
  `defaultLocale`. An adapter that holds the devices gets every locale instead (D24).
- A task has no functions to call, so its client reaches `accept` and `cancel` through an internal call that
  opens a transaction of its own. The group functions and `removeUser` stay functions: a task that needs one
  triggers an event or a job of a function that lists it.
- The client is available where emails are: functions, event functions, tasks, middleware and raw routes
  that declare it. `getRelkit()` does not offer it, as it does not offer emails.

### D7. The service's functions, and who may call them

| Function           | Route the CLI writes                             | Input                                                                       |
| ------------------ | ------------------------------------------------ | --------------------------------------------------------------------------- |
| `listInbox`        | `GET /notifications`                             | `filter` (`all`, `unread`, `archived`), `cursor`, `limit` (20, at most 100) |
| `getSummary`       | `GET /notifications/summary`                     | none; returns `unseen`, `unread`, `userId`, `channel`                       |
| `markSeen`         | `POST /notifications/seen`                       | none: everything up to now                                                  |
| `markRead`         | `POST /notifications/read`                       | `{ ids }` or `{ all: true }`, never both                                    |
| `archive`          | `POST /notifications/archive`                    | `{ ids }`                                                                   |
| `getPreferences`   | `GET /notifications/preferences`                 | none                                                                        |
| `setPreference`    | `PUT /notifications/preferences`                 | `notification`, `channel`, `enabled`                                        |
| `registerDevice`   | `POST /notifications/devices`                    | D10                                                                         |
| `unregisterDevice` | `DELETE /notifications/devices/[installationId]` | the installation ID                                                         |
| `getPushIdentity`  | `POST /notifications/push/identity`              | `adapter`; written with `--provider onesignal` only (D25)                   |

Three more are for handlers and have no route:

| Function          | Input                                                  |
| ----------------- | ------------------------------------------------------ |
| `addToGroup`      | `group`, `users` (a user ID or up to 500 of them; D23) |
| `removeFromGroup` | `group`, `users`                                       |
| `removeUser`      | `userId` (D26)                                         |

- The service has no route of its own. The application's route files mount the functions by name, as for
  an import, so an application can leave any out, move it or add a rate limit. The route files declare
  `client` as usual, and `api.notifications.*` follows from the function names.
- Every function of the first table but `unregisterDevice` needs a signed-in user and takes the user from
  the session, never from the input. `userId` in the options reads the ID from the session; the default is
  `session.user.id`. Without an auth service `relkit check` fails with `RELKIT_NOTIFICATION_AUTH` and
  names the service.
- The three of the second table take the user from the input, so a route for one would let any caller act
  for any user. A handler calls them as `context.functions.notifications.addToGroup(…)`. The CLI writes no
  route for them, and a route file that names one fails the check with
  `RELKIT_NOTIFICATION_SERVER_ONLY`. An application that lets its users join a group writes its own
  function, which decides and then calls `addToGroup`.
- A row of another user is treated as absent: `markRead` with a foreign ID changes nothing and says how
  many it changed.
- `markRead` takes one object with two optional fields and refuses both and neither. A union would have no
  fields for a route file to map.
- Cursors are (created, id), so a new notification does not shift a page. Counts are database counts; the
  summary stops at 100 and says so, which the badge shows as "99+".

### D8. A worker over the delivery table, not jobs

The generated server starts one loop when the graph has a notification with push, under
`RELKIT_WORKER_ROLE=worker` (the default), through `runtimeOwner.worker` as the native job worker does.

1. Find due rows: `pending` with the next time passed, or `sending` with an expired lease.
2. Claim each with a conditional `updateMany` on its ID and state. One instance wins; no `SKIP LOCKED` is
   needed, and it is the same on three databases.
3. Check again: expired, device gone, preference turned off, or `unless` fulfilled means `expired` or
   `skipped`.
4. Call the adapter with a 30-second timeout, at most 10 calls at a time per connection.
5. Store the outcome.

It asks again at once while it finds work, and after one second when it does not. A jobs-based worker was
the plan's answer. It would cap delivery near one run a second, ask MySQL and SQLite applications for a
second store, and leave `after` working on one provider of three.

| Outcome                       | The worker does                                                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `accepted`                    | `sent`, with the provider's ID                                                                                                               |
| `gone`                        | `skipped`, and removes the device                                                                                                            |
| `retry`                       | waits 10 seconds, 1 minute, 5 minutes, 30 minutes, then 2 hours, with jitter and never less than `retryAfterMs`; `failed` after six attempts |
| `refused`, scope `message`    | `failed`                                                                                                                                     |
| `refused`, scope `connection` | stops the connection for 5 minutes on that instance, keeps the rows and the devices, logs `RELKIT_NOTIFICATION_CONNECTION_REFUSED`           |
| a throw or a timeout          | as `retry`                                                                                                                                   |

Any row ends as `expired` when its `ttl` passes. A wrong key therefore costs a delay, not the device
table.

The loop makes every kind of call of D3, not pushes alone, with the same claim, the same waits and the same
table of outcomes. A `join` or a `leave` reads the membership first and ends as `skipped` when the table no
longer says so (D23). `gone` on a `join` removes the device, as on a push. A connection that is refused
stops all its kinds. The four other kinds have no `ttl` and end as `failed` after six attempts. One that ends as `failed` is
logged with `RELKIT_NOTIFICATION_SYNC_FAILED`, its kind, the group and the provider's reason, and never an
address. Production has no Inspector, and the provider's copy is out of step from then on.

**At least once.** A crash between the provider's answer and the write sends again. The delivery's UUID is
the provider's idempotency key where the adapter has one, and `collapseKey` replaces the first copy on the
device elsewhere. The documentation says so.

The lease is 60 seconds, longer than a call. On shutdown the loop stops claiming and waits for its calls
within the drain timeout. `createRelkit()` starts no worker, and an `api` instance stores and delivers
nothing, as with jobs.

Each call has a client span with the notification, the connection and the outcome. No title, body, address
or user ID goes into a span or a log.

### D9. The live channel is a notice

The service's channel is `<service>.inbox`, with `{ userId }` as its partition and the events `created`
(`id`, `notification`, `title`, `body`, `url`) and `updated` (no content; some rows changed). Its guard
compares the session's user with the partition and reads no database, since a guard runs before every frame.

Publishes leave after commit and at most once. Core sends a channel event at once, so the service's channel
carries an internal mark that puts its events in the invocation's held sends, beside its events and job
triggers. `defineChannel` gains no option and every other channel behaves as before. A held event that fails
is logged with `RELKIT_DB_HELD_SEND_FAILED`.

The events of one `send` are one held send. They leave 32 users at a time, each user's in order, and the
response waits for them 3 seconds at most: what is left then is interrupted, and one record says that the
publish failed, without a user. Outside an invocation's transaction an event has the same limit. The limit is for
each `send`, so a handler that sends three times to a store that hangs waits 9 seconds.

At most once is enough: the table is the truth, and the hook reads
it again on `onCaughtUp`, on `onGap` and when the window gets focus. A failed publish is logged and never
fails a `send`.

Each user is a partition of the channel, so a partition counts towards the profile's limit of 10,000 only
while it holds an unexpired event or a live lease. An append removes a few expired ones and remembers the
last sequence it removed, so an old checkpoint of a removed partition is still answered as a gap.

A channel needs Redis, so the service does too unless `inbox: { live: false }`. Then `getSummary` answers
`channel: null` and the hook polls once a minute. The `RELKIT_APP_STORE_REQUIRED` message of this channel
names that option beside `cache`.

### D10. Devices

`registerDevice` takes `installationId` (a UUID the browser makes and keeps), `adapter`, `platform`
(`web`, `ios`, `android`), `address` (`{ kind: "token", token }` or `{ kind: "fid", fid }`) and `locale`.
It is an upsert on the installation and sets the last seen time.

- **One address, one user.** Registering an installation or an address another user holds moves it. A
  shared browser never gets the previous user's pushes after the next sign-in.
- **Sign-out.** The installation ID is a random secret only that browser knows, so `unregisterDevice` asks
  for no session. `usePush` sees that the identity changed and calls it. Whoever guesses the ID can only
  stop pushes.
- **An expired session keeps its device.** A user who has not opened the application for a week is who push
  is for.
- At most 20 devices per user; the least recently seen goes first.
- The adapter must be the one of a `push` entry that has device targets, or the call is refused.
- **Groups follow the device.** A device that registers, or registers a new address, joins its user's
  groups at the provider. One that is removed for any reason but `gone` leaves them, so a browser that
  signed out gets no group push (D23).
- Pruning runs hourly in the worker of D8, and in an inbox-only application's server too: devices unseen
  for `staleAfter`, items past `retention`, and finished deliveries older than 30 days, in batches.

### D11. The push adapter contract

```ts
// relkit/notifications/provider
export interface PushProvider<Extras = never, Audience = never> {
  send(
    message: PushMessage<Extras>,
    target: PushTarget<Audience>,
    context: PushContext,
  ): Promise<PushResult>;
  /** Carries a group change or a removed user to the provider. Declared as `groups` or `forget`. */
  sync?(change: PushChange, context: PushContext): Promise<PushResult>;
  /** Stops a message the provider still holds. Declared as `cancel`. */
  cancel?(id: string, context: PushContext): Promise<PushResult>;
  /** Signs the proof a browser shows the provider. Declared as `identity`. */
  identify?(userId: string, context: PushContext): Promise<{ token: string; expiresAt: Date }>;
}
export type PushMember =
  | { kind: "device"; address: DeviceAddress; platform: "web" | "ios" | "android" }
  | { kind: "user"; userId: string };
export type PushTarget<Audience = never> =
  PushMember | { kind: "audience"; audience: { group: string } | { provider: Audience } };
export type PushChange =
  | { kind: "join" | "leave"; group: string; member: PushMember }
  | { kind: "forget"; userId: string };
export interface PushMessage<Extras = never> {
  id: string;
  title: string;
  body?: string;
  url?: string;
  imageUrl?: string;
  data: Readonly<Record<string, string>>;
  notification: string;
  urgency: "passive" | "active" | "timeSensitive";
  collapseKey?: string;
  ttlSeconds: number;
  /** The title and body of every other locale, for an adapter that declares `languages` (D24). */
  localized?: Readonly<Record<string, { title: string; body?: string }>>;
  provider?: Extras;
}
export interface PushContext {
  signal: AbortSignal;
  entry: string;
  idempotencyKey: string;
}
export type PushResult =
  | { status: "accepted"; id?: string }
  | { status: "gone"; reason: string }
  | { status: "retry"; reason: string; retryAfterMs?: number }
  | { status: "refused"; scope: "message" | "connection"; reason: string };
```

- Outcomes are values, not errors as in emails, because the worker has to tell four of them apart and a
  provider can report a dead device inside a 200. A throw still means "retry".
- An adapter declares data: `definePushBehavior({ targets: "device", addresses: ["token", "fid"] })` or
  `definePushBehavior({ targets: "user" })`. `targets: "user"` means the provider holds the devices: one
  delivery per user, no row in `Device`, and `gone` removes nothing.
- The same data says what else it can do, and RelKit asks for nothing an adapter did not declare:

  ```ts
  // @relkit/fcm
  definePushBehavior({
    targets: "device",
    addresses: ["token", "fid"],
    audiences: { maxBytes: 1500 },
    groups: true,
  });
  // @relkit/onesignal
  definePushBehavior({
    targets: "user",
    audiences: { maxBytes: 3000 },
    groups: true,
    languages: true,
    cancel: true,
    forget: true,
    identity: true,
  });
  ```

  `audiences` lets a broadcast use the entry, with the size an audience's message may have (D22).
  `groups` lets `to: { group }` and needs the method `sync` (D23). `languages` asks for `localized`
  (D24). `cancel` needs the method `cancel`, `forget` the method `sync`, and `identity` the method
  `identify` (D25, D26). What an entry lacks is a type error that says so in a sentence, as an email's
  `scheduledAt` is, and fails the check.

- A relative `url` becomes absolute before the adapter sees it, with the entry's `appUrl` option, which
  every adapter has. Without one the push opens no page, and the worker logs that once.
- `notification` is the notification's name, such as `orders.orderShipped`. It takes the place of the
  plan's category, for an adapter that maps it to a channel or a tag of its provider.
- The capability is named `push`, not `notification`: it sends pushes, and the inbox does not use it.
- Three optional methods ship, each behind declared data: `sync`, `cancel` and `identify`. An adapter that
  declares none is the first draft's adapter. The starter declares groups and audiences, so it has `sync`
  and shows an author one optional method. Batches, receipts (Expo) and a
  provider that writes the whole text itself (Novu) are each an addition later, added the same way, and
  their sheets say what they need.
- The conformance suite is `createPushConformanceHarness` in `@relkit/testing/push-conformance`. The author
  plays the provider's answers with a stub `fetch`. It covers each target the adapter declares, each of the
  four outcomes, abort, the idempotency key and a key that never reaches an error or a log, and the cases
  of each method the adapter declares.

### D12. Development and tests: a second local outbox

`relkit dev` stores each push under `.relkit/state/push`, the newest 200, and sends nothing, with or
without an entry. `relkit check` prints one line that says so and names `--send-push`. With the flag the
entry is used and its variables are required. A user with no device still leaves an outbox entry marked
"no device", so a developer sees the push before a browser is set up.

The owner decided this on 20 December 2026. The rule "the email outbox is the one local stand-in" becomes
two named outboxes; stores still have none.

The test application runs no worker. `await app.notifications.deliver()` runs what is due at the test
clock's time; `sent()` reads the pushes and `inbox(userId)` the items. A test replaces the entry with
`createTestPushFake()` to play an outcome.

A broadcast is stored in the outbox with its audience, and `sent()` returns it with its `to`. The four
other kinds of call (D3) are not made under `relkit dev` without the flag; their rows end as `skipped`.
`createTestPushFake()` records every call it gets, so a test can read which user joined which group.

### D13. Client hooks take the application's routes

```tsx
const inbox = useNotifications(api.notifications, { onCreated: (n) => toast(n.title) });
const preferences = useNotificationPreferences(api.notifications);
const push = usePush(api.notifications, fcmWeb({ firebaseConfig, vapidKey }));
```

- The first argument is the `api` member of the service, checked by structure. A route the application did
  not mount is a type error that names it.
- `useNotifications` reads `getSummary` for `userId` and the channel's name, then subscribes. That needs
  `useChannel` to wait: it gains `enabled`, like the query hooks.
- `useInfiniteRoute` builds its cache key without the input (`finite-hooks.ts`), so "all" and "unread"
  would overwrite each other. The key gains the input of the first page. This is a bug fix in Core and
  has its own changeset.
- Marking rows read updates the cached pages at once and puts them back on an error.
- `usePush` returns `permission` (`default`, `granted`, `denied`, `unsupported`), `enabled`, `enable()`,
  `disable()` and `error`. It asks for permission only inside `enable()`. Safari on iOS outside an
  installed application answers `unsupported`.
- `usePush` takes `{ onMessage }` as a third argument. It is called with the title, body, link and data of
  a push that arrives while the page is open. A push without an inbox row, such as a broadcast, has no
  `created` event, so this is how a page shows it.
- The client half says which routes it needs: `fcmWeb()` the two device routes, `oneSignalWeb()` the route
  of `getPushIdentity` (D25). A missing one is the same type error.
- The hooks are in `@relkit/client/react`, which holds the channel types. They import no Effect module.

### D14. Two adapters

**`@relkit/fcm`**: `fcm({ projectId, clientEmail, privateKey, appUrl, timeout, validateOnly, groupPrefix })`, reading
`FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY`. One request per device to the v1 API, or one
for an audience. The access token is signed with WebCrypto and renewed five minutes before it ends, with
one refresh at a time; the old one serves until its end when Google gives no new one. `UNREGISTERED` is `gone`; `QUOTA_EXCEEDED` is `retry` after at least a minute;
5xx is `retry`, and so are `SENDER_ID_MISMATCH` and the `THIRD_PARTY_*` codes, which depend on the device: a
user can register a token of another project, and a refused connection would let that one device hold up
every push. A refused token exchange is `refused` with scope `connection`, and so are Google's own 401 `UNAUTHENTICATED`
and, for a send, its 403 `PERMISSION_DENIED`. Any other 401 or 403, such as the page of a proxy, a 404 without
FCM's code and a 200 without the name of a message are `retry`. `INVALID_ARGUMENT` is `refused` with scope `message` and never removes a device.
`validateOnly: true` sends FCM's `validate_only`: FCM checks each message and delivers none.
`@relkit/fcm/client` exports `fcmWeb()`, over the optional peer `firebase`. The service worker file is the
application's; the integration page gives it.

A group is the topic named by the entry's `groupPrefix` and the group's name (D23). `join` and `leave` are the v1 topic subscription calls, one per device.
409 on a `join` is `accepted`, a `leave` asks for `allowMissing`, and the code `UNREGISTERED` is `gone`; another
404 of Google is `refused` with scope `message` and removes no device. A call that FCM refuses for a missing permission is
`refused` with scope `message`, not `connection`: a service account that may only send keeps sending, and
the reason names the role `roles/firebasecloudmessaging.admin`.

**`@relkit/onesignal`**: `onesignal({ appId, apiKey, identityKey, appUrl, timeout, groupPrefix })`, reading
`ONESIGNAL_APP_ID`, `ONESIGNAL_API_KEY` and `ONESIGNAL_IDENTITY_KEY` (D25). `targets: "user"`, by
`external_id`. A 200 with an empty or a missing `id` is `gone`: nobody was subscribed. 429 is `retry`
after the `Retry-After` header, which OneSignal always sends, and 5xx is `retry`, also when its body is
not JSON. 401, and a 403 that OneSignal's own key check wrote, are `refused` with scope `connection`. 400, and
a 403 whose text names the app's plan, are `refused` with scope `message`. Any other 403, such as the page of a
proxy, is `retry`. `@relkit/onesignal/client` exports
`oneSignalWeb({ appId, locale })`, which signs the browser in with `login(userId, token)` and out with
`logout()` over OneSignal's page script, and registers no device with RelKit.

A group is the tag named by the entry's `groupPrefix` and the group's name, with the value `1`. OneSignal
does not say which characters a tag key takes. A key that has any but letters, digits and `_`, or more than
64 characters, gets `_` in their place, is cut to 31, and ends in `_` and 32 characters (128 bits) of the
SHA-256 hash of the whole name: `relkit_depot-cairo` is `relkit_depot_cairo_` and the hash. A shorter hash
would let a user who chooses a part of a name search for the tag of another group. Two groups never share a
tag. It is set
and removed with the update-user call, and a send to the group is a `filters` entry on that tag. When
OneSignal does not know the user yet, the `join` creates the user with the external ID and the tag and no
subscription, and OneSignal ties a browser to that user at its first sign-in. OneSignal caps the tags of
one user by plan: a `join` past the cap is refused and ends as `failed`. A `leave` or a `forget` for a
user OneSignal does not know is `accepted`.

`forget` is the delete-user call and `cancel` the cancel-message call. With an identity key the adapter
signs a token for the user on the user endpoints (D25).

What RelKit's fields become. `provider` is laid over the result (D21):

| RelKit                  | FCM                                                                                              | OneSignal                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| `title`, `body`         | `notification.title`, `notification.body`                                                        | `headings`, `contents`, by language (D24); without a body the title is `contents` |
| `imageUrl`              | `notification.image`                                                                             | `big_picture`, `chrome_web_image`, `ios_attachments`                              |
| `url`                   | `data.url`, and `webpush.fcm_options.link` when it is `https:`                                   | `url`                                                                             |
| `data`                  | `data`                                                                                           | `data`                                                                            |
| `urgency`               | `android.priority`, `apns-priority`, the `interruption-level` of `aps`, the web header `Urgency` | `priority`, `ios_interruption_level`                                              |
| `collapseKey`           | `android.collapse_key`, `android.notification.tag`, `apns-collapse-id`, the web header `Topic`   | `collapse_id`, `web_push_topic`                                                   |
| `ttl`                   | `android.ttl`, `apns-expiration`, the web header `TTL`                                           | `ttl`                                                                             |
| the notification's name | `fcm_options.analytics_label`, when the name fits FCM's format                                   | `name`                                                                            |
| the delivery's ID       | none: FCM has no idempotency key                                                                 | `idempotency_key`                                                                 |
| a device                | `token` or `fid`                                                                                 | not used                                                                          |
| a user                  | not used                                                                                         | `include_aliases.external_id`, with `target_channel: "push"`                      |
| a group                 | `topic`, under the prefix                                                                        | `filters`, on the group's tag under the prefix                                    |

Sheets under `docs/specs/push-adapters/` prepare Novu and Web Push. Novu's says which contract additions it
needs, that its own inbox and preferences would compete with RelKit's, and that the answer to its trigger never names
a dead device: Novu tells of one only by its `message.failed` webhook. Web Push's says that it needs a third address kind, an allow-list of push hosts against request
forgery, and a key pair that must be backed up.

### D15. Web first; React Native waits

`@relkit/client` cannot run in a native application in production today: mutations and socket upgrades
without an `Origin` are refused, the identity request sends no custom header, and the socket opens without
one. That is a change of its own. `Device.platform` already has `ios` and `android`, so it will need no
migration, and an adapter maps all three.

### D16. Inspector

A page Notifications under Runtime: the list from the graph; per notification, a preview of each channel
from an example or a form; "Send test"; the outbox; and the latest deliveries with state, attempts and last
error. Two actions join the vocabulary. `notification.preview` renders and writes nothing.
`notification.send` takes a user ID and an input and needs a confirmation, as `email.send` does. Addresses
are never shown, only adapter, platform and last seen. Both path allow-lists have to learn the new paths,
which is where the email pages failed first.

A broadcast is previewed and has no "Send test": a test would reach the whole audience. The deliveries
show their kind, so a `join` that the provider refused is read with its reason.

### D17. Exported services may not carry a notification yet

A package's notification would need the notifications service of the application that imports it. That is a
new requirement kind and a question of mapping. Until then `relkit check` in a package fails with
`RELKIT_SERVICE_EXPORT_NOTIFICATION`, and a package offers an event or a hook instead.

### D18. Codes

`RELKIT_NOTIFICATION_SERVICE_MISSING`, `…_SERVICE_DUPLICATE`, `…_PREFERENCE`, `…_CHANNELS`, `…_DATABASE`,
`…_AUTH`, `…_CONTENT`, `…_PAYLOAD_TOO_LARGE`, `…_RECIPIENTS`, `…_CONNECTION_REFUSED`, and
`RELKIT_SERVICE_EXPORT_NOTIFICATION`. A push without an entry in production uses the existing
`RELKIT_APP_STORE_REQUIRED`, and an ambiguous one `RELKIT_CONNECTION_REQUIRED`.

The provider review adds six: `…_BROADCAST` (a broadcast with an inbox, a preference or a wait, or
through an entry without audiences; D22), `…_GROUP` (a group's name or list; D23), `…_SERVER_ONLY` (a
route for a function that is for handlers; D7), `…_PROVIDER_OPTION` (a key in `provider` that RelKit
owns; D21), `…_IDENTITY` (a OneSignal entry that sends without verified sign-ins; D25) and
`…_SYNC_FAILED` (a call that keeps a provider in step failed for good; D8).

### D19. Effect rules and the reviewer

Every code change follows the `use-effect` skill and passes the traits check, and each phase that edits
code ends with the `effect-reviewer` agent. The worker is an Effect program with scoped ownership; the
adapters and the client take no Effect dependency.

### D20. Room to grow

Four shapes are chosen so that a later addition changes nothing an application wrote against this change.
The provider review used the last two for D21 to D26. What is still to come is named here.

- **A channel is named as its `providers` category is.** `channels.push` uses `providers.push`, and the
  inbox uses none. Email or SMS as a channel would be `channels.email` over `providers.email` and
  `channels.sms` over a category `sms`.
- **A category holds named entries.** A second push provider is a second key of `providers.push`. A device
  keeps the adapter it registered with (D10), and a notification names an entry with `connection`.
- **`to` is a union.** A user ID and a list were its first two members; a group and the provider's
  audience are the next two (D22, D23). An inbox row for each member of a group needs no new member:
  it is `to: { group }` on a notification that is not a broadcast, which fails today, with the worker
  writing the rows from `Membership`.
- **An adapter says what it can do as data** (D11), and `provider` carries the options only it has. A
  feature several providers share becomes one option of RelKit that only the adapters declaring it accept,
  as `scheduledAt` is for emails. `sync`, `cancel` and `identify` were added that way. One call for many
  users of one send, which OneSignal's alias list allows, is the next.

### D21. `provider` is the provider's own request

The first draft gave `channels.push.provider` to "the adapter's own options" and listed none. It is now the
provider's send request itself, typed by the adapter in the provider's field names. The provider's
reference is its documentation, and nothing is renamed.

```ts
// with fcm(): the platform blocks of FCM's message
channels: {
  push: {
    provider: {
      android: { notification: { channel_id: "orders", sound: "default" } },
      apns: { payload: { aps: { sound: "default", badge: 1 } } },
      webpush: { notification: { icon: "/icons/order.png" } },
    },
  },
},

// with onesignal(): any field of its create-message request
channels: {
  push: {
    provider: ({ orderId }) => ({
      android_channel_id: "8f2c7c1e-5d0b-4a52-9d7e-0f6f1c2b3a44",
      ios_badgeType: "Increase",
      ios_badgeCount: 1,
      thread_id: orderId,
      web_buttons: [{ id: "track", text: "Track", url: `https://shop.example/orders/${orderId}` }],
    }),
  },
},
```

- It is a value, or a function of the input, as `collapseKey` is. The function runs at send time beside
  `content`, and its result is stored with the rendered message.
- The adapter builds its request from the message (D14 has the table) and lays `provider` over it. A field
  in `provider` wins; an object is merged with the one the adapter built, and a list replaces it.
- A key that says who gets the message, or that RelKit sets, is not in the type and fails with
  `RELKIT_NOTIFICATION_PROVIDER_OPTION`, at the check for a value and at the send for a function: FCM's
  `name`, `token`, `fid`, `topic` and `condition`; OneSignal's `app_id`, `target_channel`,
  `idempotency_key`, `include_aliases`, `include_subscription_ids`, `included_segments`,
  `excluded_segments` and `filters`. An audience is written in `to` (D22).
- With `provider.android_v2` the adapter leaves its own `android` out, since FCM refuses both.
- `raw` holds a field that is newer than the adapter's types. It is laid on last and is not checked.
- The size limit of D6 counts it.
- A hosted template needs nothing more: `provider: ({ code }) => ({ template_id, custom_data: { code } })`.
  With a `template_id` the adapter leaves its own `headings` and `contents` out, so the template's text
  is used; the inbox still gets the text of `content`.
- OneSignal's send time is `send_after` there, and FCM has none. RelKit's own wait stays `after`. A
  message OneSignal holds for later is `sent` in RelKit, and `cancel` stops it (D26).
- What `provider` asks for and the provider refuses ends the delivery as `failed`, with the provider's
  reason, which the Inspector shows. The conformance suite cannot check a provider's own fields.

RelKit names for the common options (`sound`, `badge`, `channelId`, `actions`) were the alternative. Each
would be a second name for a field every provider documents under its own, each has rules of its own per
platform, and the list would never be whole.

### D22. A broadcast goes to the provider's own audience

```ts
// src/services/blog/notifications/new-post.notification.ts
export const newPost = defineNotification({
  input: z.object({ slug: z.string(), title: z.string() }),
  content: ({ slug, title }) => ({ title, url: `/blog/${slug}` }),
  broadcast: true,
});

// with fcm()
await context.notifications.blog.newPost.send({ to: { provider: { topic: "news" } }, input });
await context.notifications.blog.newPost.send({
  to: { provider: { condition: "'news' in topics && 'ar' in topics" } },
  input,
});

// with onesignal()
await context.notifications.blog.newPost.send({
  to: { provider: { included_segments: ["Subscribed Users"], excluded_segments: ["Staff"] } },
  input,
});
await context.notifications.blog.newPost.send({
  to: { provider: { filters: [{ field: "tag", key: "plan", relation: "=", value: "pro" }] } },
  input,
});
```

`broadcast: true` says that the provider picks the receivers. One request leaves, and the provider sends to
everybody it matches, which can be millions. RelKit does not know who they are, so:

- It is push alone. The inbox is off without being written, and `channels: { inbox: true }` fails the
  check with `RELKIT_NOTIFICATION_BROADCAST`.
- No user's choice applies. `preference`, `after` and `unless` fail the same check, and `getPreferences`
  does not list the notification. Whoever does not want it leaves the audience: the group (D23), the
  topic or the segment.
- `to` is `{ provider }`, typed by the adapter, or `{ group }` (D23). A user ID is a type error there, and
  an audience is a type error on a notification that is not a broadcast. An entry whose adapter declares
  no `audiences` fails the check.
- `send` writes one item and one delivery in the caller's transaction, with the idempotency rule of D6.
  The receipt has the shape it always has: `{ id, duplicate, channels: { inbox: "off", push: "queued" } }`.
- The worker makes one call. `accepted` keeps the provider's message ID, which `cancel` uses. An answer
  that nobody matched is `skipped`.
- The size limit is the adapter's for an audience: 1,500 bytes with `fcm()`, since FCM allows a topic
  message half of what a device's may hold, and 3,000 with `onesignal()`.
- With `fcm()` a broadcast has one language: the call's `locale`, else `defaultLocale`. A topic per
  language is the application's. `onesignal()` gets every locale (D24).

What `to: { provider }` takes:

| Adapter       | Audience                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `fcm()`       | `{ topic }` or `{ condition }`                                                                                                           |
| `onesignal()` | `{ included_segments, excluded_segments? }`, `{ filters }`, `{ include_aliases }` or `{ include_subscription_ids }`, as its API has them |

The flag is on the notification and not only in `to`, so that the check can refuse an inbox and a
preference before the first send, and so that a notification a user turned off can never be sent past
that choice. RelKit builds no audience engine: a segment is made in OneSignal, and a topic or a tag by D23
or by the provider's own SDK in a native application.

### D23. A group is held by the provider and kept in step by RelKit

```ts
// a handler that knows who works where
await context.functions.notifications.addToGroup({ group: "depot-cairo", users: driverId });
await context.functions.notifications.removeFromGroup({ group: "depot-cairo", users: [a, b] });

// one push to everybody in it
await context.notifications.fleet.roadClosed.send({ to: { group: "depot-cairo" }, input });
```

A group is a named set of users that the provider can send to in one call: an FCM topic with a subscription
per device, or a OneSignal tag on each user. RelKit holds who is in it, in
`Membership`, and carries every change to the provider.

RelKit holds the list because FCM needs somebody to. A topic subscription belongs to one registration, is
lost when its FID or token changes, and cannot be made from a web page. Only the server that knows a
user's devices can subscribe them, and subscribe the next device again.

- `users` is a user ID or a list of up to 500. A name has 1 to 100 of the characters `a-z`, `A-Z`, `0-9`,
  `-`, `_`, `.` and `~`, which is what an FCM topic may hold, and is not `.` or `..`, which `fetch` resolves
  in a path. Anything else fails with
  `RELKIT_NOTIFICATION_GROUP`.
- At the provider the group is the entry's `groupPrefix` followed by the name: `relkit_depot-cairo` by
  default. The prefix keeps a group apart from a topic or a tag the application already has, from the
  eleven tag keys OneSignal reserves, and, when each environment sets its own, from another environment
  on the same provider project. `groupPrefix: ""` turns it off. An audience written in `to: { provider }`
  is sent as written.

  ```ts
  providers: { push: { default: fcm({ groupPrefix: "prod_" }) } },
  // the group "depot-cairo" is the topic "prod_depot-cairo"
  ```

- `groupPrefix` is an option of every adapter that declares `groups`, as `appUrl` is of every adapter. It
  is set before the first group: RelKit does not move what the provider holds under an old prefix, and
  adding the members again fills the new name.
- A OneSignal tag key may take fewer characters than a group's name, so `onesignal()` rewrites a name that
  has others (D14). The group keeps its name in RelKit, and the integration page shows the tag.
- Each change writes the membership and the calls that carry it, in the caller's transaction: a `join` or
  a `leave` delivery per device with `fcm()`, and per user with `onesignal()`. The worker makes them with
  the retries of D8. It reads the membership again before each call, so a `join` and a `leave` that pass
  each other end as the table says.
- A device joins and leaves with its user (D10). The `leave` row carries the address, since the device
  row is gone by then.
- `to: { group }` is a broadcast (D22), to the topic or to a filter on the tag. It reaches whoever the
  provider has in the group at that moment: a member added a second ago can miss it.
- Adding a member again queues the calls again. That is the repair for a call that failed six times.
- A user can join before they have a device. With `fcm()` the device joins when it registers (D10). With
  `onesignal()` the `join` creates the user at OneSignal with the tag when OneSignal does not know the
  user yet, so the tag waits for the first browser that signs in (D14).
- A call that failed for good is logged with `RELKIT_NOTIFICATION_SYNC_FAILED` (D8). OneSignal caps the
  tags of one user by plan, and every group is one tag, so a `join` past the cap fails that way. An
  application whose users are in many groups is better served by `fcm()`.
- An application reads `Membership` as it reads any table of the service. There is no list function.
- Without a push entry, or with an adapter that declares no `groups`, the membership is stored and no
  call is made.

A group send writes no inbox row and asks no preference, as any broadcast. `Membership` is what a later
change needs to write the inbox for each member (D20).

### D24. Every language, for a provider that holds the devices

With `fcm()` RelKit knows each device's locale and renders for it (D6). With `onesignal()` RelKit has no
device, and the first draft sent `defaultLocale` to everybody unless the handler named a locale.

```ts
export const notifications = defineNotificationsService({
  defaultLocale: "en",
  locales: ["en", "ar"],
});
```

- `locales` lists the languages the application writes. Its default is `defaultLocale` alone.
- For an adapter that declares `languages`, a send without a `locale` renders the push once per locale and
  the message carries them all. `onesignal()` puts them in `headings` and `contents`, and OneSignal picks
  by the language it holds for the user. OneSignal requires the key `en`; without English in `locales` it
  gets the text of `defaultLocale`.
- `url`, `imageUrl` and `data` have one value at OneSignal. They come from `defaultLocale`.
- A send with a `locale` sends that one, as before.
- `oneSignalWeb({ locale })` tells OneSignal the user's language. Without it OneSignal uses the browser's.
- The size limit applies to each locale's text.

### D25. The browser proves who it is

OneSignal holds the devices, and its page script decides which user a browser belongs to:
`OneSignal.login(externalId)`. Without identity verification OneSignal believes it. "What the provider
review changed" says what that let anybody do.

OneSignal's answer is a token the server signs: ES256, with the app ID as `iss`, the user as
`identity.external_id`, and at most one hour to live. The key pair is made in OneSignal's dashboard.

```ts
// relkit.config.ts: reads ONESIGNAL_IDENTITY_KEY beside the two it read before
providers: { push: { default: onesignal() } },

// the browser: the application writes what it wrote before
const push = usePush(api.notifications, oneSignalWeb({ appId }));
```

- `identityKey` is the private key as PEM. It is needed where the entry sends, as its other variables
  are: `relkit start` fails without it and names it.
- `identityKey: false` is the way out, for an application that still has a client on a cross-platform
  SDK, which cannot send a token yet. The server then logs `RELKIT_NOTIFICATION_IDENTITY` at each start
  and says what that leaves open. `getPushIdentity` returns the user's ID without a token, and the
  browser signs in with the ID alone, as in the first draft. `relkit dev` without the key does the same
  and logs nothing.
- The service gains `getPushIdentity`. It takes the user from the session and the adapter's name from the
  input, and returns `{ userId, token, expiresAt }`, good for ten minutes. The input has no field for a
  user. With two entries of one adapter it names the entry with `connection`, as a notification does.
  The CLI writes the route with `--provider onesignal`.
- `oneSignalWeb()` calls it, signs in with `login(userId, token)` before it asks for permission, and
  answers OneSignal's event `userJwtInvalidated` with a new token.
- The adapter signs with WebCrypto, as `fcm()` signs its access token. It signs a token of the same kind
  for the user endpoints behind groups and `removeUser`, which stop taking the app key once OneSignal
  checks tokens. The pages do not say whether they take a token before that, so the rule is the token first,
  and the app key once after a 401 or a 403.
- OneSignal checks tokens only after the owner turns on "Token Identity Verification" in its dashboard,
  for the whole app. RelKit cannot turn it on. The integration page gives the order: deploy with the key,
  then turn it on. A user endpoint refuses the app key only while it is on, so the
  worker asks once after start and logs `RELKIT_NOTIFICATION_IDENTITY` while it is off.
- With it on, a visitor who is not signed in has no subscription, and signing out turns the browser's
  off. Both are OneSignal's rules, and the integration page says so.
- The contract's method is `identify`, declared as data, so another provider with a signed client
  identity needs no new function.

### D26. `cancel`, and removing a user

```ts
const { id } = await context.notifications.orders.orderShipped.send({ to: customerId, input });
await context.notifications.orders.orderShipped.cancel(id);
// { id, inbox: "removed" | "none", push: { stopped: 1, recalling: 0, sent: 0 } }

await context.functions.notifications.removeUser({ userId });
```

`cancel` takes a notification back. An application cannot write the service's tables (D3), so without it
a wrong notification could only wait for its retention.

- The inbox row is removed, and `updated` is published.
- A push that has not left ends as `cancelled`. It is counted in `stopped`.
- A push that has left through an adapter that declares `cancel` gets a `cancel` delivery, which the
  worker carries to the provider. It is counted in `recalling`. OneSignal stops a message it still holds
  or is still sending. One that has reached a device stays there: no provider takes that back.
- A push that has left through any other adapter is counted in `sent`. FCM has no such call.
- It joins the caller's transaction, as `send` does. An unknown `id` changes nothing, and the counts say
  so.

`removeUser` removes what the service holds of a user: items, deliveries, devices, choices and
memberships, in one transaction. Before the rows go it queues the calls that tell the provider: a `leave`
per device and group, and a `forget` for an adapter that declares it, which `onesignal()` answers with the
delete-user call. It is for handlers and has no route (D7).

Those rows carry the user's ID, and a `leave` the address, until the worker has made the call. One that
the provider accepted is deleted at once. One that failed for good stays for the retention of deliveries,
so that the owner can see which user the provider still has.

The first draft had no way to delete a user's notifications. An application that deletes accounts needs
one, whatever its provider.

### D27. What stays with the provider's own API

Every field of a send and every way to pick its receivers is reachable. The rest of the two APIs is not a
push send, and RelKit wraps none of it.

| Provider API                                                                                    | Reached through                                                                 |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| FCM `messages:send`: its fields                                                                 | The table of D14, then `provider` (D21)                                         |
| FCM `messages:send`: `token` and `fid`                                                          | A device (D10)                                                                  |
| FCM `messages:send`: `topic` and `condition`                                                    | A broadcast (D22)                                                               |
| FCM `validate_only`                                                                             | `fcm({ validateOnly: true })` (D14)                                             |
| FCM topic subscriptions: create and delete                                                      | Groups (D23)                                                                    |
| FCM topic subscriptions: list                                                                   | Not used: `Membership` is the record                                            |
| FCM device groups and the Instance ID endpoints                                                 | Not supported: both are deprecated                                              |
| FCM delivery data and the BigQuery export                                                       | Firebase's own; the adapter sets `analytics_label` to the notification's name   |
| OneSignal create message: its push fields                                                       | The table of D14, then `provider` (D21)                                         |
| OneSignal create message: one user                                                              | A user (D11)                                                                    |
| OneSignal create message: alias lists, subscription IDs, segments and filters                   | A broadcast (D22)                                                               |
| OneSignal templates in a send, `send_after`, delivery by time zone, throttle, the frequency cap | `provider` (D21)                                                                |
| OneSignal language maps                                                                         | `locales` (D24)                                                                 |
| OneSignal cancel message                                                                        | `cancel` (D26)                                                                  |
| OneSignal update user: tags                                                                     | Groups (D23)                                                                    |
| OneSignal update user: language                                                                 | `oneSignalWeb({ locale })` (D24)                                                |
| OneSignal delete user                                                                           | `removeUser` (D26)                                                              |
| OneSignal identity verification                                                                 | `getPushIdentity` (D25)                                                         |
| OneSignal create user                                                                           | Groups, for a user OneSignal does not know yet (D23); otherwise its page script |
| OneSignal aliases and subscriptions                                                             | OneSignal's page script, in the browser                                         |
| OneSignal view message, history, outcomes and exports                                           | OneSignal's own; the delivery keeps the message ID to ask with                  |
| OneSignal segments and templates: create, change, delete                                        | OneSignal's dashboard or API: they are set up, not sent                         |
| OneSignal tags with a value, and other user properties                                          | OneSignal's own; a group is a tag with the value `1`                            |
| OneSignal email, SMS, in-app messages, journeys, Live Activities and custom events              | Not a push send; email and SMS as channels are D20's                            |

An operation of this list that an application comes to need is added as D11 says: a method the adapter
declares as data, and one call or option of RelKit that only the adapters declaring it accept.

## Risks / Trade-offs

- **The import path is new and Labs, and this is its first built-in user.** A channel in an import has only
  a unit test. → Tasks 0.1 to 0.3 run both before anything is built; D2 names the fallback.
- **Members of an import are typed as `any` today.** The registry writes
  `typeof import(".../service.js")["function:createPayment"]`, a name the module does not export, and
  `skipLibCheck` hides the error; a small reproduction under TypeScript 7.0.2 gives `any`. The hooks and
  `context.functions.notifications.*` would inherit it. → Task 0.1 checks it in an application, and it is
  fixed on the import path, for every import, first in task 1.3.
- **Two worker instances poll once a second.** → One indexed query. The loop does not start without a
  push notification; pruning alone runs hourly.
- **A burst.** 10 calls at a time and 200 ms a call is about 50 pushes a second per instance and
  connection. → Stated in the operations page with how to add instances; the limit is an entry option if a
  real application meets it.
- **SQLite has one writer.** → Claims and results are single short writes; task 2.8 measures a burst next to
  requests.
- **`content` runs at send time.** A delayed push keeps the text it was sent with, also after a deploy. →
  Wanted: the user gets what the event meant. The page says so.
- **Titles and bodies pass through Google, Apple and OneSignal.** → The authoring page says to keep secrets
  out of a push and to vary the text with `channel`.
- **A lost FCM key stops pushes quietly.** → Rows are kept until `ttl`, the code is logged as an error, and
  the Inspector shows the connection as refused.
- **Two open changes edit "Complete add command surface".** → The second to land reconciles the list.
- **A topic is open.** A native client can subscribe itself to any FCM topic once it knows the name. → The
  page says that a broadcast carries nothing private, and that a private push goes to users.
- **The provider's copy of a group lags, and a call can fail.** → `Membership` is the record; a failed
  `join` is logged with a code and shown in the Inspector with its reason; adding the member again
  repairs it (D23).
- **OneSignal caps the tags of one user by plan.** A user in more groups than the cap cannot join the
  next one. → The `join` fails with a reason that names the cap and is logged; the integration page says that
  `onesignal()` fits few groups per user.
- **`onesignal()` creates users who have no subscription.** A user who is added to a group before they
  turn push on exists at OneSignal from then on. → The integration page says so; whether a plan counts
  such a user is the owner's to check.
- **A prefix that changes leaves the provider's old copies behind.** → It is set before the first group,
  and the page gives the repair.
- **`provider` can ask for what the provider refuses.** → The delivery fails with the provider's reason
  and no other is harmed; the page says that these fields are the provider's and are not checked (D21).
- **OneSignal checks tokens only after a switch in its dashboard.** Until then RelKit signs them and
  nobody reads them. → The integration page gives the order, and the worker logs while the switch is off (D25).
- **A broadcast cannot be taken back from a device, and a test would reach everybody.** → The Inspector
  offers no test send for one, and `relkit dev` sends none without the flag.
- **The change grew.** The provider review added one table, four functions and seven tasks. → The
  owner kept all seven. Each addition has tasks of its own, so one can still be struck without another.

## Migration Plan

Nothing existing changes behaviour but the `useInfiniteRoute` key, which can only refetch. An application
adopts the feature with `relkit add notification`, a migration and, for push, an entry. Going back is
removing the files and creating a migration that drops the five tables.

The logistics application moves in its own repository: RelKit 1.x first, then the built-in service beside or
in place of its own. Its table is `notifications` and the new ones are prefixed, so both can exist while its
rows are copied. Its rows are not touched by this change.

## Settled questions

The owner settled these on 24 December 2026, before the work started.

- **The logistics application is not touched.** Task 6.2 proves its flows in a scratch 1.x application of
  the same shape.
- **No provider key is needed to finish.** Task 6.3 proves the path against local stubs of both APIs, and
  against the owner's test projects when their keys are in the environment. Without them the integration
  pages say so and the live proof stays listed in `tasks.md` under "After this change". The live proof needs
  an app of its own at OneSignal, since the identity switch stops every client that sends no token, and the
  role `roles/firebasecloudmessaging.admin` on the Firebase service account.

## Spike result

Phase 0 ran on 24 December 2026 at `7ee8a8932` plus the plan, with a scratch service inside `packages/relkit`
that is removed. Every item is a go; three needed a change to the design.

| Item          | Result            | What it showed                                                                                                                                                                                          | What changed                                                                 |
| ------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 0.1 Mount     | Go                | One service mounted as `notifications` and as `alerts` in one application; the graph and the registry hold both sets of names.                                                                          | The members and the contract are attached in plain source (D2)               |
| 0.1 Types     | Go, with a fix    | The members of every import are `any`, also those of a package. Reading each member's type from the export gives the real one, and a wrong input fails with `TS2353`.                                   | Task 1.3, for packages too                                                   |
| 0.2 Tables    | Go                | On SQLite, Postgres 16 and MySQL 8.4 `create` and `up` made the prefixed tables, a second `create` wrote nothing, and a write by the application was refused with `RELKIT_SERVICE_IMPORT_WRITE_DENIED`. | None                                                                         |
| 0.3 Channel   | Go                | In Chromium the owner received the event; another user and a visitor were refused. Without the channel the application needs no `cache`.                                                                | `live: false` also takes the channel out of the functions' dependencies (D2) |
| 0.4 Rollback  | Go, with a change | The row rolls back on the three databases, and the channel event did not. Held like an event, it is dropped, and with Redis stopped the send still succeeds.                                            | The service's channel holds its events (D9)                                  |
| 0.4 Task      | Go, with a change | A task cannot call a function today. Through an internal call the row is committed on its own.                                                                                                          | The client uses that call (D6)                                               |
| 0.4 Claim     | Go                | Two processes and 1,001 rows on each database: each row went to one of them.                                                                                                                            | None                                                                         |
| 0.5 Providers | Go                | "Corrections to the plan's provider facts" has each answer and rule.                                                                                                                                    | D14, D21, D23, D25                                                           |

**The first event of a user can be lost.** A checkpoint is a position in a sequence that all channels share,
and a partition without an event moves its history start along with that sequence. A subscriber of an empty
partition, whose first event follows any event of another channel, gets a gap (`expired`) in its place. The
inbox would list the row and never call `onCreated`. It is a bug of the realtime providers, and task 1.8
fixes it there.

The places that match the text `importService`, all in `packages/cli/src`:

| Place                                                                                    | Reads the shared list                                                 |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `compiler/discovery/ast-prefilter-scan.ts`, `compiler/discovery/source-facts-factory.ts` | Yes: the check fails without it                                       |
| `database/migrate-imports.ts`                                                            | Yes: the tables are missing from the migration, with no message       |
| `scaffolding/project-discovery-members.ts`, `commands/env-imports.ts`                    | Yes                                                                   |
| `compiler/discovery/evaluator-siblings.ts`, `cache/check-imported-packages.ts`           | Yes, for one rule; the built-in service has no sibling and no package |
| `imports/import-source-edit.ts`, `imports/import-source.ts`, `imports/service-target.ts` | No: they edit imports of packages                                     |

What the next phases must know:

- Inside `relkit` no registry is generated, so a list of names has the type `never`, and the service's source
  needs one typed helper for its dependencies and its database.
- A claim is one committed write (`transaction: "per-call"`), outside a function call.
- A function that another service calls is in the public `functions` of the service.
- The spike used a linked `relkit`. A packed one is proved in 1.4, and `relkit dev` in 1.8.
- Chromium without a head blocks a WebSocket to localhost unless it starts with
  `--disable-features=LocalNetworkAccessChecks`; the client then uses HTTP.
