# notifications Specification

## Purpose

Defines how a RelKit application tells its users that something happened: the notification descriptor,
preferences, sending and taking back, broadcasts, the built-in service with its inbox, groups, the live
channel, the client hooks and the test helpers. Notifications are a Labs feature.

## ADDED Requirements

### Requirement: Notifications are Labs

`relkit/notifications`, the built-in service and the client hooks of this capability SHALL be Labs. Their
exports SHALL carry `@experimental`, their documentation pages SHALL carry the Labs badge, and the maturity
table SHALL list them as Labs.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** the `notifications` area is Labs and every exported declaration of it carries `@experimental`

### Requirement: A notification is a plain descriptor

`defineNotification` SHALL return an immutable descriptor. It SHALL accept `id`, `title`, `description`,
`input`, `content`, `channels`, `preference`, `urgency`, `broadcast`, `sensitiveFields` and `examples`, of
which only `input` and `content` SHALL be required. `channels` SHALL hold `inbox`, on unless it is `false`, and `push`,
off unless it is set; a broadcast has its own defaults. At least one channel SHALL be on. An unknown option
SHALL be a type error on its key.

#### Scenario: The smallest descriptor

- **WHEN** `src/services/orders/notifications/order-shipped.notification.ts` exports
  `orderShipped = defineNotification({ input, content })`
- **THEN** `relkit check` passes and the graph has the notification `orders.orderShipped`, with the inbox on
  and push off

#### Scenario: Push is added

- **WHEN** a notification sets `channels: { push: true }`
- **THEN** the inbox and push are both on

#### Scenario: No channel

- **WHEN** a notification sets `channels: { inbox: false }`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_CHANNELS`

#### Scenario: Waiting on an inbox that is off

- **WHEN** a notification sets `inbox: false` and `push: { after: "2 minutes", unless: "seen" }`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_CHANNELS` and says that `unless` reads the inbox

### Requirement: A broadcast is declared on the notification

`broadcast: true` SHALL make a notification one push to an audience the provider holds. Its inbox SHALL be
off and its push on without either being written. It SHALL NOT take an inbox, `preference`, `after` or
`unless`, and SHALL need an entry whose adapter declares audiences; each SHALL fail `relkit check` with
`RELKIT_NOTIFICATION_BROADCAST`.

#### Scenario: The smallest broadcast

- **WHEN** a notification sets `input`, `content` and `broadcast: true` in an application whose push entry
  is `fcm()`
- **THEN** `relkit check` passes, and the graph shows it with the inbox off and push on

#### Scenario: An inbox

- **WHEN** a broadcast sets `channels: { inbox: true }`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_BROADCAST` and says that a broadcast is push alone

#### Scenario: A preference

- **WHEN** a broadcast sets `preference: "optIn"`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_BROADCAST`

#### Scenario: An entry without audiences

- **WHEN** a broadcast's entry has an adapter that declares no audiences
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_BROADCAST` and names the entry

### Requirement: A broadcast is sent to an audience

`send` of a broadcast SHALL take an audience as `to`, SHALL store one item and one delivery whatever the size
of the audience, and SHALL return one receipt. A broadcast SHALL NOT appear in `getPreferences`.

#### Scenario: A user as the receiver

- **WHEN** a broadcast is sent with `to: userId`, or a notification that is not one with `to: { group }`
- **THEN** type-checking reports one error on `to`

#### Scenario: One row for a million devices

- **WHEN** a broadcast is sent to a topic with a million subscribers
- **THEN** one item and one delivery are stored, and the receipt says `inbox: "off"` and `push: "queued"`

#### Scenario: A repeated key

- **WHEN** the same broadcast is sent twice with one `idempotencyKey`
- **THEN** the second call returns the first `id` with `duplicate: true` and stores nothing

#### Scenario: The settings screen

- **WHEN** a user calls `getPreferences` in an application that has a broadcast
- **THEN** the broadcast is not in the list

### Requirement: Content is rendered from the input at send time

`content` SHALL be a synchronous function of the input and of `{ locale, channel }`, called once per channel
and locale. It SHALL return `title` and optionally `body`, `url`, `imageUrl` and `data`, whose values SHALL
be strings. `url` SHALL be a path that begins with one `/`, or an `https:` address.

#### Scenario: A shorter text for push

- **WHEN** `content` returns one body for the channel `push` and another for `inbox`
- **THEN** the push carries the first and the inbox row the second

#### Scenario: An unsafe link

- **WHEN** `content` returns `url: "javascript:alert(1)"` or `url: "//evil.example"`
- **THEN** the send fails with `RELKIT_NOTIFICATION_CONTENT` and nothing is stored

#### Scenario: A field the input lacks

- **WHEN** `content` reads `input.eta` and the schema has no `eta`
- **THEN** type-checking fails on `eta`

### Requirement: A notification says who may turn it off

`preference` of a notification SHALL be left out, `"required"` or `"optIn"`. Left out, both channels SHALL
start on and the user MAY turn each off. `"required"` SHALL ignore the user's choices. `"optIn"` SHALL keep
push off until the user turns it on. A notification SHALL need no category or group.

#### Scenario: An unknown value

- **WHEN** a notification sets `preference: "optional"`
- **THEN** type-checking reports one error on it

#### Scenario: A rule that says nothing

- **WHEN** a notification sets `preference: "optIn"` and has no push
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_PREFERENCE`

#### Scenario: An urgent offer

- **WHEN** a notification sets `preference: "optIn"` and `urgency: "timeSensitive"`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_PREFERENCE`

### Requirement: Users choose channels per notification

A user's choice SHALL be kept per notification and channel and SHALL be applied on every send. Without a
choice the notification's default SHALL apply. `getPreferences` SHALL return one entry per notification of
the application, with its name, its `title` and `description` when it has them, each channel's state and
whether the user can change it. `setPreference` SHALL take the notification's name, the channel and the
state.

#### Scenario: Push is turned off

- **WHEN** a user has turned push off for `orders.orderShipped` and it is sent with both channels
- **THEN** the inbox has the row, no push is stored, and the receipt says `push: "off"`

#### Scenario: Two notifications of one service

- **WHEN** the same user is then sent `orders.orderDelayed` with both channels
- **THEN** its push is stored

#### Scenario: A required notification

- **WHEN** a user calls `setPreference` for a `required` notification
- **THEN** the call is refused and later sends still reach both channels

#### Scenario: An opt-in push without a choice

- **WHEN** an `optIn` notification with push is sent to a user who never chose
- **THEN** the inbox has the row and no push is stored

#### Scenario: The settings screen

- **WHEN** that user calls `getPreferences` in an application that also has a `required` notification
- **THEN** `orders.orderShipped` shows push off and can be changed, and the required one shows both channels
  on and cannot

### Requirement: Handlers send through the context

A function, event function, task, middleware or raw route that lists a notification under
`dependencies.notifications` SHALL reach `context.notifications.<service>.<word>.send`. `send` SHALL take
`to`, `input`, and optionally `idempotencyKey` and `locale`. `to` SHALL be a user ID or a list of user IDs,
or an audience for a broadcast. For one user ID `send` SHALL return the receipt
`{ id, duplicate, channels }`. The recipient SHALL never be taken from the session.

#### Scenario: An order ships

- **WHEN** a function calls `context.notifications.orders.orderShipped.send({ to: userId, input })`
- **THEN** the user's inbox has one unread row, and the receipt says `inbox: "stored"`

#### Scenario: No session

- **WHEN** an event function sends to the user named in the event
- **THEN** it is stored as from a function with a session

#### Scenario: Invalid input

- **WHEN** `send` receives an input that fails the schema
- **THEN** it fails with the validation issues and stores nothing

#### Scenario: Undeclared

- **WHEN** a handler uses a notification it does not list
- **THEN** type-checking fails

### Requirement: One call can tell several users

`to` SHALL accept a list of 1 to 500 user IDs. For a list `send` SHALL drop repeated IDs and SHALL return one
receipt per user in the order given. All of it SHALL be stored or none.

#### Scenario: A requester and a driver

- **WHEN** `send` is called with `to: [requesterId, driverId]`, and the driver turned the inbox off for that
  notification
- **THEN** two receipts come back, the first with `inbox: "stored"` and the second with `inbox: "off"`

#### Scenario: Too many

- **WHEN** `send` is called with a list of 501 users
- **THEN** it fails with `RELKIT_NOTIFICATION_RECIPIENTS` and stores nothing

### Requirement: A send joins the caller's transaction

A send from a function whose invocation uses the service's database SHALL be part of that invocation's
transaction. Elsewhere it SHALL be one transaction of its own.

#### Scenario: The handler fails after sending

- **WHEN** a function sends a notification and then throws or returns a declared error
- **THEN** the user has no row, no push is delivered and no live event is published

#### Scenario: A task

- **WHEN** a task sends a notification and then fails
- **THEN** the notification stays

#### Scenario: The application's own channels

- **WHEN** a function publishes on a channel of the application and then throws
- **THEN** that event has left as before this change

### Requirement: A repeated key sends once

`idempotencyKey` SHALL be unique per notification and user. A repeated send SHALL store nothing and SHALL
return the first `id` with `duplicate: true`.

#### Scenario: An event is redelivered

- **WHEN** an event function that passes `context.trigger.event.instanceId` runs twice for one event
- **THEN** each user has one row and at most one push

#### Scenario: One key for two users

- **WHEN** one key is used for two users
- **THEN** both are notified

### Requirement: A notification can be taken back

The client SHALL offer `cancel(id)`. It SHALL remove the inbox row, SHALL end every push of that
notification that has not left as `cancelled`, and SHALL queue one call for each push that left through an
adapter that declares `cancel`. It SHALL return what it did as counts, SHALL join the caller's transaction as
`send` does, and SHALL change nothing for an unknown `id`.

#### Scenario: Before the push left

- **WHEN** a notification whose push waits two minutes is cancelled after one
- **THEN** the inbox row is gone, no push is sent, and the result says `inbox: "removed"` and `stopped: 1`

#### Scenario: After it left through Firebase

- **WHEN** a notification whose push FCM accepted is cancelled
- **THEN** the inbox row is gone and the result says `sent: 1`

#### Scenario: A message OneSignal still holds

- **WHEN** a notification whose push OneSignal holds for a later time is cancelled
- **THEN** the result says `recalling: 1`, and the worker asks OneSignal to stop it

#### Scenario: The handler fails after cancelling

- **WHEN** a function cancels a notification and then throws
- **THEN** the inbox row is still there

#### Scenario: An unknown ID

- **WHEN** `cancel` gets an ID that is not one of this notification
- **THEN** nothing changes and every count is 0

### Requirement: One built-in service holds the state

`defineNotificationsService` in a service's `service.ts` SHALL mount the inbox, preferences, devices,
memberships and deliveries under the folder's name. It SHALL need no option, and SHALL accept `inbox`,
`devices`, `defaultLocale`, `locales`, `database` and `userId`. It SHALL NOT list the application's notifications. An application
with a notification SHALL have exactly one.

#### Scenario: No option

- **WHEN** `src/services/notifications/service.ts` exports `notifications = defineNotificationsService()` in
  an application with sign-in and one database entry
- **THEN** `relkit check` passes, and a notification added later needs no change to that file

#### Scenario: No service

- **WHEN** an application defines a notification and no notifications service
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_SERVICE_MISSING` and names the command that adds it

#### Scenario: Two services

- **WHEN** two folders call `defineNotificationsService`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_SERVICE_DUPLICATE` and names both

#### Scenario: The application already has a `notifications` service

- **WHEN** `src/services/notifications` is the application's own and the built-in one is in
  `src/services/alerts`
- **THEN** both work, and the built-in members are `alerts.listInbox` and so on

### Requirement: The tables are part of the application's migrations

The service's entities SHALL join its database service under the folder's prefix and SHALL be created by the
application's migrations. Postgres, MySQL and SQLite SHALL be supported. The application SHALL be able to
read them and SHALL NOT write them.

#### Scenario: The first migration

- **WHEN** a developer adds the service and runs `relkit db migrate create`
- **THEN** one migration creates the five prefixed tables and changes no other table

#### Scenario: A MongoDB application

- **WHEN** the service's database is a `mongo()` entry
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_DATABASE` and lists the supported drivers

### Requirement: User IDs and keys are compared exactly

Two user IDs, or two idempotency keys, that differ in case, in an accent or in a trailing space SHALL be
different on every database. One of more than 255 characters SHALL fail the send with
`RELKIT_NOTIFICATION_TOO_LONG` before anything is written, and the message SHALL NOT contain the value.

#### Scenario: Two users on MySQL

- **WHEN** `Ada` and `ada` are each notified with the key `shipped` on MySQL
- **THEN** each has one notification, and neither lists the other's

#### Scenario: An ID that is too long

- **WHEN** a notification is sent to a user ID of 256 characters
- **THEN** the send fails with `RELKIT_NOTIFICATION_TOO_LONG` on every database

### Requirement: A user reaches only their own inbox

The service SHALL offer `listInbox`, `getSummary`, `markSeen`, `markRead`, `archive`, `getPreferences` and
`setPreference`. Each SHALL take the user from the session and SHALL fail as unauthenticated without one.
Rows of another user SHALL be treated as absent. `markRead` SHALL take `ids` or `all: true`, and SHALL refuse
both and neither as invalid input.

#### Scenario: A route for markRead

- **WHEN** a route file sets `POST: "notifications.markRead"`
- **THEN** `relkit check` passes, and the body `{ "all": true }` marks the user's inbox as read

#### Scenario: Someone else's notification

- **WHEN** a user calls `markRead` with the ID of another user's notification
- **THEN** nothing changes and the result says that 0 were changed

#### Scenario: No session

- **WHEN** `listInbox` is called without a session
- **THEN** it fails as unauthenticated

### Requirement: Some functions of the service are for handlers

The service SHALL offer `addToGroup`, `removeFromGroup` and `removeUser`, which take the user from the input
and SHALL be reachable from a handler as functions of the service. The CLI SHALL write no route for them, and
a route file that names one SHALL fail `relkit check` with `RELKIT_NOTIFICATION_SERVER_ONLY`.

#### Scenario: A handler adds a driver

- **WHEN** a function that lists `notifications.addToGroup` under `dependencies.functions` calls it with
  `{ group: "depot-cairo", users: driverId }`
- **THEN** the membership exists, and calling it again leaves one membership

#### Scenario: A route for it

- **WHEN** a route file names `notifications.addToGroup`
- **THEN** `relkit check` fails with `RELKIT_NOTIFICATION_SERVER_ONLY` and says to call it from a function
  of the application

### Requirement: A group is a named set of users

`addToGroup` and `removeFromGroup` SHALL take a group's name and a user ID or a list of 1 to 500, and SHALL
store the memberships in the caller's transaction. A name outside 1 to 100 of the characters `a-z`, `A-Z`,
`0-9`, `-`, `_`, `.` and `~`, the names `.` and `..`, or a longer list, SHALL fail with `RELKIT_NOTIFICATION_GROUP`.

#### Scenario: A name FCM cannot hold

- **WHEN** `addToGroup` gets the group `depot/cairo`
- **THEN** it fails with `RELKIT_NOTIFICATION_GROUP` and stores nothing

#### Scenario: A name that a path resolves

- **WHEN** `addToGroup` gets the group `..`
- **THEN** it fails with `RELKIT_NOTIFICATION_GROUP` and stores nothing, for every adapter

#### Scenario: Too many users

- **WHEN** `addToGroup` gets 501 users
- **THEN** it fails with `RELKIT_NOTIFICATION_GROUP` and stores nothing

#### Scenario: The handler fails after adding

- **WHEN** a function adds a user to a group and then throws
- **THEN** the user is not in the group and no call to a provider is queued

### Requirement: What the service holds of a user can be removed

`removeUser` SHALL remove the user's items, deliveries, devices, choices and memberships in one transaction.
It SHALL queue the calls that take the user's devices out of their groups and, for an adapter that declares
`forget`, the user out of the provider. A queued call SHALL be deleted when the provider has accepted it.

#### Scenario: An account is deleted

- **WHEN** `removeUser` runs for a user with inbox rows, two devices, a choice and a group
- **THEN** none of those rows is left, and the rows of other users are unchanged

#### Scenario: OneSignal forgets the user

- **WHEN** `removeUser` runs in an application whose push entry is `onesignal()`
- **THEN** one call is queued, and the worker deletes the user at OneSignal

#### Scenario: After the provider answered

- **WHEN** the worker has made that call and OneSignal accepted it
- **THEN** no row of the service names the user

### Requirement: The inbox pages and counts in the database

`listInbox` SHALL return rows newest first with a `nextCursor` that a new row does not shift, filtered by
`all`, `unread` or `archived`. `getSummary` SHALL return the unseen and unread counts, each stopping at 100.
Seen, read and archived SHALL be separate. Rows older than the retention SHALL NOT be returned.

#### Scenario: A row arrives between two pages

- **WHEN** a user reads a page, a notification arrives, and the user reads the next page
- **THEN** no row repeats and none is missed

#### Scenario: Opening the inbox

- **WHEN** `markSeen` runs for a user with three unread rows
- **THEN** `unseen` is 0 and `unread` is 3

### Requirement: The service is served by the application's route files

The built-in service SHALL have no route of its own. An application SHALL serve its functions by naming them
in route files.

#### Scenario: A route is left out

- **WHEN** an application has no route for `notifications.archive`
- **THEN** no path archives a notification, and the rest works

### Requirement: The live channel is a notice

With `inbox.live` on, the service SHALL publish `created` and `updated` on one channel partition per user
after the write commits. Its guard SHALL admit only that user. A failed publish SHALL NOT fail the call that
caused it.

#### Scenario: Another user's partition

- **WHEN** a signed-in user subscribes with another user's ID
- **THEN** the subscription is refused

#### Scenario: The first notification of a user

- **WHEN** a user with no earlier live event is subscribed, another channel publishes, and the user is notified
- **THEN** the subscriber receives `created`, not a gap

#### Scenario: Redis is down

- **WHEN** a notification is sent while the channel's store does not answer
- **THEN** the send succeeds, the failure is logged, and the row is in the next list

#### Scenario: Live updates are off

- **WHEN** the service sets `inbox: { live: false }` and the application has no `cache`
- **THEN** `relkit check` passes, and with live on it fails and names both `cache` and that option

### Requirement: Hooks work over the application's routes

`@relkit/client/react` SHALL export `useNotifications` and `useNotificationPreferences`, whose first argument
is the service's member of the application's `api`. `useNotifications` SHALL return the rows, `unseen`,
`unread`, paging and the marking actions, and SHALL read the inbox again after a live event, a reconnect, a
gap and a return to the window. Without a channel it SHALL poll.

#### Scenario: A live notification

- **WHEN** a component uses `useNotifications(api.notifications)` and the user is notified
- **THEN** the row and the counts appear without a reload

#### Scenario: A service of another name

- **WHEN** the service is mounted as `alerts` and the component passes `api.alerts`
- **THEN** the hook works the same

#### Scenario: A missing route

- **WHEN** the application serves no route for `listInbox`
- **THEN** type-checking fails at the hook's first argument and names `listInbox`

#### Scenario: Marking fails

- **WHEN** `markRead` is refused by the server
- **THEN** the row is shown as unread again

### Requirement: Traces carry no content

A send and a delivery SHALL record spans that name the notification and the outcome and SHALL NOT record a
title, a body, an address or a user ID. Fields named in `sensitiveFields` SHALL be hidden in recorded input
and in the Inspector.

#### Scenario: A traced send

- **WHEN** a notification is sent in a traced invocation
- **THEN** the trace shows a span with its name and the channels, and none of its text

### Requirement: Tests read what was sent

A test application SHALL offer `app.notifications.sent()`, `app.notifications.inbox(userId)` and
`app.notifications.deliver()`, which runs what is due at the test clock's time. `sent()` SHALL include a
broadcast with its audience. No test SHALL reach a push provider unless it replaces the entry itself.

#### Scenario: A broadcast in a test

- **WHEN** a test sends a broadcast with `to: { group: "staff" }` and calls `deliver()`
- **THEN** `sent()` has one push whose `to` is that group

#### Scenario: A delayed push

- **WHEN** a test sends a notification whose push waits two minutes unless seen, moves the clock three
  minutes and calls `deliver()`
- **THEN** `sent()` has one push, and it has none when the inbox was marked seen before
