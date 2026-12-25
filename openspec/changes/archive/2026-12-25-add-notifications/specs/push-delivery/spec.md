# push-delivery Specification

## Purpose

Defines how a notification's push reaches a device: the adapter contract and what an adapter declares, the
devices, the delivery worker with waiting, retries and pruning, provider options, audiences and groups at
the provider, languages, the signed identity, the local outbox, and the Firebase and OneSignal adapters.
Push delivery is a Labs feature.

## ADDED Requirements

### Requirement: Push delivery is Labs

`relkit/notifications/provider`, the capability `push`, the local push outbox, `usePush`, `@relkit/fcm` and
`@relkit/onesignal` SHALL be Labs, with `@experimental` on every export and the Labs badge on every page.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** both packages and the entry are Labs

### Requirement: One contract for push adapters

`relkit/notifications/provider` SHALL publish the interface `PushProvider` with the one required operation
`send`, which receives a rendered message, one target and a context with an abort signal, the entry's name
and an idempotency key, and answers `accepted`, `gone`, `retry` or `refused`. `refused` SHALL say whether
the message or the connection is at fault. An adapter SHALL NOT see a descriptor, a schema or a preference.

#### Scenario: An adapter receives a finished message

- **WHEN** a push is delivered
- **THEN** the adapter gets the title, body, absolute link, string data, the notification's name and one
  target, and nothing else of the application

#### Scenario: The contract loads nothing else

- **WHEN** an adapter imports `relkit/notifications/provider`
- **THEN** no module of the built-in service is loaded

### Requirement: An adapter has other operations only when it declares them

`PushProvider` SHALL have the optional operations `sync`, `cancel` and `identify`. RelKit SHALL call one only
on an adapter that declared it as data, and the conformance suite SHALL fail an adapter that declares one it
does not have.

#### Scenario: An adapter with `send` alone

- **WHEN** an adapter implements `send`, declares device targets and declares nothing else
- **THEN** it passes the conformance suite, and RelKit calls no other operation on it

#### Scenario: Declared and not written

- **WHEN** an adapter declares `cancel` and has no `cancel` operation
- **THEN** the conformance suite fails it and names the operation

### Requirement: An adapter declares who holds the devices

An adapter SHALL declare, as data, `targets: "device"` with the address kinds it takes, or
`targets: "user"` when the provider holds the devices. The declaration SHALL be readable without loading the
adapter's runtime.

#### Scenario: RelKit holds the devices

- **WHEN** a user with three devices is notified through `fcm()`
- **THEN** the adapter is called three times, once per address

#### Scenario: The provider holds the devices

- **WHEN** the same user is notified through `onesignal()`
- **THEN** the adapter is called once with the user's ID, and no device row is read

### Requirement: An adapter declares what else it can do

An adapter SHALL declare as data, beside its targets, any of `audiences` with the size a message to one may
have, `groups`, `languages`, `cancel`, `forget` and `identity`. The declaration SHALL be readable without
loading the adapter's runtime. A use of what the selected entry's adapter did not declare SHALL be a type
error that names the entry and what it lacks, and SHALL fail `relkit check`.

#### Scenario: The two shipped adapters

- **WHEN** the declarations of `@relkit/fcm` and `@relkit/onesignal` are read
- **THEN** the first has device targets, audiences and groups, and the second has user targets, audiences,
  groups, languages, `cancel`, `forget` and `identity`

#### Scenario: A group through an adapter without groups

- **WHEN** a broadcast whose entry's adapter declares no `groups` is sent with `to: { group: "staff" }`
- **THEN** type-checking reports one error that names the entry and says that it does not support groups

### Requirement: A push selects its entry by `connection`

A notification's push SHALL use the `providers.push` entry its `connection` names, else `default`, else the
only one.

#### Scenario: Two entries and no choice

- **WHEN** `providers.push` holds two entries, neither keyed `default`, and a push names none
- **THEN** `relkit check` fails with `RELKIT_CONNECTION_REQUIRED` and lists both

### Requirement: Provider options are the provider's own request fields

`channels.push.provider` SHALL be a value or a function of the input, typed by the selected adapter in the
provider's own field names. The adapter SHALL lay it over the request it built, and a field in it SHALL win.
A key that names the receivers or that RelKit sets SHALL NOT be in the type and SHALL fail with
`RELKIT_NOTIFICATION_PROVIDER_OPTION`. `raw` SHALL hold fields the type does not know and SHALL NOT be
checked.

#### Scenario: An Android channel

- **WHEN** a notification through `fcm()` sets
  `provider: { android: { notification: { channel_id: "orders" } } }`
- **THEN** the request to FCM has that channel beside the title and body RelKit set

#### Scenario: A value from the input

- **WHEN** a notification through `onesignal()` sets `provider: ({ orderId }) => ({ thread_id: orderId })`
- **THEN** each send carries its own `thread_id`

#### Scenario: A hosted template

- **WHEN** a notification through `onesignal()` sets a `template_id` in `provider`
- **THEN** the request has the template and none of RelKit's `headings` and `contents`, and the inbox row
  has the text of `content`

#### Scenario: The receivers

- **WHEN** `provider` holds `include_aliases` or `topic`
- **THEN** type-checking reports an error on that key, and a send that reaches it at run time fails with
  `RELKIT_NOTIFICATION_PROVIDER_OPTION` and stores nothing

#### Scenario: The provider refuses a field

- **WHEN** the provider answers that a field of `provider` is invalid
- **THEN** that delivery ends as `failed` with the provider's reason, the device is kept and the other
  deliveries go on

### Requirement: A broadcast is one call to the provider's audience

A send of a notification with `broadcast: true` SHALL store one delivery and SHALL make one call with an
audience target: the group, or the provider's own audience as the adapter types it. It SHALL read no device,
no preference and no inbox row. An answer that nobody matched SHALL end the delivery as `skipped`. The
provider's message ID SHALL be kept.

#### Scenario: An FCM topic

- **WHEN** a broadcast through `fcm()` is sent with `to: { provider: { topic: "news" } }`
- **THEN** one request leaves with `topic: "news"`, whatever the number of devices

#### Scenario: A OneSignal segment

- **WHEN** a broadcast through `onesignal()` is sent with
  `to: { provider: { included_segments: ["Subscribed Users"] } }`
- **THEN** one request leaves with that segment and no alias

#### Scenario: Two ways at once

- **WHEN** `to: { provider }` through `onesignal()` holds both `filters` and `included_segments`
- **THEN** type-checking reports an error, since OneSignal takes one way of targeting per request

#### Scenario: Nobody matched

- **WHEN** OneSignal answers 200 with an empty `id`
- **THEN** the delivery is `skipped` and nothing is retried

### Requirement: A group is kept at the provider

For an entry whose adapter declares `groups`, each change of a membership SHALL be carried to the provider by
the worker: per device for an adapter with device targets, per user for one with user targets. The worker
SHALL read the membership again before each call. A device that registers or changes its address SHALL join
its user's groups, and a device that is removed for a reason other than `gone` SHALL leave them. A send with
`to: { group }` SHALL reach the provider as that group's audience.

#### Scenario: A user with two devices joins

- **WHEN** `addToGroup` adds a user who has two devices registered through `fcm()`
- **THEN** FCM gets two topic subscriptions

#### Scenario: A new address

- **WHEN** one of those devices registers a new address
- **THEN** the new address is subscribed to the user's groups without a call from the application

#### Scenario: Sign-out

- **WHEN** that browser's device is removed after sign-out
- **THEN** it is unsubscribed from the user's groups, and a later push to the group does not reach it

#### Scenario: Added and removed at once

- **WHEN** a user is added to a group and removed before the worker ran
- **THEN** no subscription is left at the provider

#### Scenario: A service account that may only send

- **WHEN** FCM refuses a topic subscription for a missing permission
- **THEN** that call ends as `failed` with a reason that names the role, and pushes of the same entry are
  still delivered

#### Scenario: OneSignal

- **WHEN** a user OneSignal knows is added to the group `drivers` through `onesignal()`
- **THEN** one update-user call sets the tag `relkit_drivers`, and a send to the group filters on that tag

#### Scenario: A name OneSignal may not take as a tag

- **WHEN** users are added to the groups `depot-cairo` and `depot.cairo` through `onesignal()`
- **THEN** each group has a tag of its own that holds only letters, digits and `_`, and a send to one group
  filters on its tag alone

#### Scenario: No adapter with groups

- **WHEN** an application without a push entry calls `addToGroup`
- **THEN** the membership is stored and no call is queued

### Requirement: A group has a name of its own at the provider

An adapter that declares `groups` SHALL use the entry's `groupPrefix` followed by the group's name as the
name at its provider, for a membership and for a send, and MAY rewrite a name the provider may not take as
long as two groups never share one. The default prefix SHALL be `relkit_`, and an empty
one SHALL turn it off. An audience written as `to: { provider }` SHALL be sent as written.

#### Scenario: The default prefix

- **WHEN** a user joins the group `depot-cairo` through `fcm()`
- **THEN** the device is subscribed to the topic `relkit_depot-cairo`, and a send with
  `to: { group: "depot-cairo" }` goes to that topic

#### Scenario: Two environments, one project

- **WHEN** staging uses `fcm({ groupPrefix: "staging_" })` and production `fcm({ groupPrefix: "prod_" })`
  in one Firebase project
- **THEN** a push to a group in staging reaches no device of production

#### Scenario: The application's own tag

- **WHEN** an application that keeps its own OneSignal tag `plan` adds a user to the group `plan`
- **THEN** the tag `relkit_plan` is set and the tag `plan` is unchanged

#### Scenario: A raw topic

- **WHEN** a broadcast is sent with `to: { provider: { topic: "news" } }`
- **THEN** the request names the topic `news`, without a prefix

### Requirement: A provider that holds the devices gets every language

For an adapter that declares `languages`, a send without a `locale` SHALL render the push once per locale of
the service's `locales` and SHALL give the adapter all of them. A send with a `locale` SHALL give that one.
Link, image and data SHALL come from `defaultLocale`.

#### Scenario: Two locales through OneSignal

- **WHEN** the service has `locales: ["en", "ar"]` and a notification is sent to a user without a `locale`
- **THEN** the request has `headings` and `contents` in both languages

#### Scenario: No English

- **WHEN** the service has `defaultLocale: "ar"` and `locales: ["ar", "fr"]`
- **THEN** the request's `en` text is the Arabic one, since OneSignal requires that key

#### Scenario: Firebase

- **WHEN** the same send goes through `fcm()` to a device whose locale is `ar`
- **THEN** that device's request has the Arabic text and no other

### Requirement: An entry with a signed identity needs its key

An entry whose adapter declares `identity` SHALL need its identity key where it sends, unless the entry turns
identity off by option, in which case the server SHALL log `RELKIT_NOTIFICATION_IDENTITY` at start. The key
SHALL NOT reach a response, a log or a span.

#### Scenario: Production without the key

- **WHEN** `relkit start` runs with `providers: { push: { default: onesignal() } }` and no
  `ONESIGNAL_IDENTITY_KEY`
- **THEN** startup fails and names the variable

#### Scenario: Turned off on purpose

- **WHEN** the entry is `onesignal({ identityKey: false })`
- **THEN** the server starts, logs `RELKIT_NOTIFICATION_IDENTITY` once, and `getPushIdentity` returns the
  user's ID without a token

### Requirement: A token names the caller alone

`getPushIdentity` SHALL take the user from the session and SHALL return the user's ID with a token for that
user alone, valid for at most ten minutes. With identity turned off, and under `relkit dev` without
`--send-push`, it SHALL return the ID without a token.

#### Scenario: A token for the caller only

- **WHEN** a signed-in user calls `getPushIdentity`
- **THEN** the token names that user, and the input has no field that names another

#### Scenario: No session

- **WHEN** `getPushIdentity` is called without a session
- **THEN** it fails as unauthenticated

### Requirement: A browser proves its user to a provider that holds the devices

The client half of an adapter that declares `identity` SHALL sign the browser in with a token of
`getPushIdentity` before it asks for permission, and SHALL fetch a new one when the provider asks.

#### Scenario: Sign-in

- **WHEN** a page with `usePush(api.notifications, oneSignalWeb({ appId }))` loads for a signed-in user
- **THEN** OneSignal's `login` is called with the user's ID and a token, before any permission prompt

#### Scenario: The token ran out

- **WHEN** OneSignal's script reports that the token is no longer valid
- **THEN** the page fetches a new one and gives it to OneSignal, without a sign-in by the user

### Requirement: A device belongs to one user

`registerDevice` SHALL take an installation ID, the adapter, the platform, the address and the locale, SHALL
take the user from the session, and SHALL replace what it knows of that installation. An installation or an
address another user holds SHALL move to the caller. A user SHALL have at most 20 devices.

#### Scenario: Two people share a browser

- **WHEN** a second user signs in and registers on a browser the first user registered
- **THEN** the first user's notifications no longer reach it

#### Scenario: The address changes

- **WHEN** an installation registers a new address
- **THEN** the user still has one row for it, with the new address

#### Scenario: An adapter that is not configured

- **WHEN** a client registers with an adapter no `push` entry uses
- **THEN** the call is refused and nothing is stored

### Requirement: A device can be removed without a session

`unregisterDevice` SHALL need only the installation ID, which SHALL be a random secret of that browser. It
SHALL answer the same whether or not the device exists.

#### Scenario: After sign-out

- **WHEN** a user signs out and the page still runs `usePush`
- **THEN** the device is removed and the user's next notification is not pushed to that browser

#### Scenario: A session expires

- **WHEN** a user's session ends without a sign-out and the application is not open
- **THEN** pushes still reach the device

### Requirement: A worker delivers from the table

Push SHALL be delivered by a worker in the application's server under `RELKIT_WORKER_ROLE=worker`, from rows
`send` stored. It SHALL need no job service. A row SHALL be taken by one instance at a time, and a row whose
instance died SHALL be taken again.

#### Scenario: No job service

- **WHEN** an application on SQLite with no job entry sends a push
- **THEN** it is delivered

#### Scenario: Two instances

- **WHEN** two instances run on one database and 1,000 pushes are due
- **THEN** each is sent once

#### Scenario: An instance dies while sending

- **WHEN** an instance stops between taking a row and storing the outcome
- **THEN** another sends it after the lease ends, with the same idempotency key

#### Scenario: The API role

- **WHEN** the only instance runs with `RELKIT_WORKER_ROLE=api`
- **THEN** sends are stored and nothing is delivered

### Requirement: A push can wait for the inbox

`channels.push` SHALL accept `after`, a duration, and `unless`, `"seen"` or `"read"`. When the time has passed
the worker SHALL look again, and SHALL skip the push when the inbox row has that state or the user has turned
push off meanwhile.

#### Scenario: Seen in time

- **WHEN** a push waits two minutes unless seen and the user opens the inbox after one
- **THEN** no push is sent

#### Scenario: Not seen

- **WHEN** nobody opens the inbox
- **THEN** the push is sent after two minutes, on every supported database

### Requirement: Each outcome has one consequence

`accepted` SHALL end the delivery. `gone` SHALL end it and remove the device. `retry`, a throw and a timeout of
30 seconds SHALL be tried again with growing waits, at most six times in all and never sooner than the provider
asked. `refused` for the message SHALL end it. `refused` for the connection SHALL pause that connection, keep
the rows and remove no device. A row past its `ttl` SHALL end as expired. The same consequences SHALL apply
to every kind of call the worker makes.

#### Scenario: A dead address

- **WHEN** the provider answers that an address is no longer registered
- **THEN** that device is removed and the user's others are kept

#### Scenario: A subscription for a dead address

- **WHEN** FCM answers a topic subscription with the code `UNREGISTERED`
- **THEN** that device is removed, as after a push

#### Scenario: A topic answer that names no dead address

- **WHEN** FCM answers 404 to a topic subscription without that code
- **THEN** the call ends as `failed` and the device is kept

#### Scenario: A wrong key

- **WHEN** a provider refuses the credentials for ten minutes and then accepts them
- **THEN** no device was removed, `RELKIT_NOTIFICATION_CONNECTION_REFUSED` was logged, and the waiting pushes
  are sent

#### Scenario: The provider asks to wait

- **WHEN** the provider answers `retry` with two minutes on the first attempt
- **THEN** the next attempt is no sooner than two minutes later

### Requirement: A call that failed for good is logged

A call of the kinds `join`, `leave`, `forget` and `cancel` that ends as `failed` SHALL be logged with
`RELKIT_NOTIFICATION_SYNC_FAILED`, its kind, the group if it has one and the provider's reason. The log
SHALL NOT hold a device address.

#### Scenario: OneSignal's cap on tags

- **WHEN** OneSignal refuses a tag because the user is at the plan's cap
- **THEN** the `join` ends as `failed`, the server logs `RELKIT_NOTIFICATION_SYNC_FAILED` with a reason
  that names the cap, and the user's pushes are still delivered

#### Scenario: Repair

- **WHEN** a tag is removed at OneSignal and the application adds the user to the group again
- **THEN** the `join` is made again and ends as `sent`

### Requirement: Accepted is not delivered

The receipt, the stored state and the documentation SHALL call a push `queued` or `sent` and SHALL NOT claim
that a device showed it. The documentation SHALL state that a push can arrive twice after a crash.

#### Scenario: Reading a state

- **WHEN** a developer looks at a delivery the provider accepted
- **THEN** its state is `sent`

### Requirement: A push has a size limit

A push whose title, body, link, data and provider options exceed 3,000 bytes SHALL fail the send with
`RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE` before anything is stored. A broadcast SHALL have the limit its
adapter declares for an audience.

#### Scenario: A long body

- **WHEN** `content` returns a body of 5,000 characters for push
- **THEN** the send fails and the inbox has no row

#### Scenario: A topic message

- **WHEN** a broadcast through `fcm()` renders 1,800 bytes
- **THEN** the send fails, since that adapter declares 1,500 for an audience

### Requirement: Old rows are removed

The server SHALL remove, at least once an hour under the worker role, devices unseen for the configured time,
inbox rows past the retention and finished deliveries older than 30 days. An inbox row whose push is not
finished SHALL stay until it is. A finished delivery SHALL keep no rendered text.

#### Scenario: A forgotten browser

- **WHEN** a device has not been seen for longer than `devices.staleAfter`
- **THEN** it is removed

### Requirement: Development stores pushes and sends none

`relkit dev` SHALL store every push in a local outbox, with or without a `push` entry, and SHALL print one
line that says so and names `--send-push`. With the flag it SHALL use the entry. A push to a user without a
device SHALL be stored and marked as such. A broadcast SHALL be stored with its audience. Without the flag no
other call SHALL reach a provider.

#### Scenario: A group in development

- **WHEN** `addToGroup` runs under `relkit dev` without the flag
- **THEN** the membership is stored and the provider is not called

#### Scenario: No entry

- **WHEN** an application with a push and no `push` entry runs under `relkit dev`
- **THEN** it starts, and a sent notification appears in the outbox

#### Scenario: The flag without an entry

- **WHEN** `relkit dev --send-push` starts the same application
- **THEN** it fails before start and names `providers.push`

### Requirement: The browser registers through one hook

`usePush(routes, adapter, options)` SHALL return `permission`, `enabled`, `enable`, `disable` and `error`. It
SHALL ask for permission only when `enable` is called, SHALL keep the registration current when the address
or the user changes, and SHALL remove it after sign-out.

#### Scenario: Loading a page

- **WHEN** a page with `usePush` loads for a user who never chose
- **THEN** no permission prompt appears

#### Scenario: A browser without push

- **WHEN** the page runs where web push is not available
- **THEN** `permission` is `unsupported` and `enable` does nothing but report it

### Requirement: A page reads a push that arrives while it is open

`onMessage` of the options of `usePush` SHALL be called with the title, body, link and data of a push that
arrives while the page is open.

#### Scenario: A push while the page is open

- **WHEN** a broadcast arrives while the page is in front
- **THEN** `onMessage` is called once with its title

### Requirement: A client half names the routes it needs

The client half of an adapter SHALL say which routes of the service it needs. One of them that the
application did not mount SHALL be a type error that names it.

#### Scenario: OneSignal without the identity route

- **WHEN** `usePush(api.notifications, oneSignalWeb({ appId }))` is written in an application that did not
  mount `getPushIdentity`
- **THEN** type-checking reports one error that names that function

#### Scenario: Firebase needs no identity route

- **WHEN** the same application uses `fcmWeb()` and mounted the two device routes
- **THEN** it type-checks

### Requirement: The Firebase adapter

`@relkit/fcm` SHALL send one HTTP v1 request per device with `fetch`, for addresses of the kinds `token` and
`fid`, or one per audience with `topic` or `condition`, and SHALL bring no server SDK. It SHALL sign its
access token with WebCrypto, reuse it, and refresh it once for calls made at the same time. It SHALL make and
remove topic subscriptions with the v1 call, one per device. With `validateOnly` it SHALL ask FCM to check
each message and deliver none. `./client` SHALL export `fcmWeb`.

#### Scenario: Already subscribed

- **WHEN** FCM answers 409 to a topic subscription
- **THEN** the call is `accepted`

#### Scenario: A link that is not https

- **WHEN** a push whose address is `http://localhost:3000/orders/1` is sent
- **THEN** the message has it in `data.url` and has no `webpush.fcm_options.link`, which FCM would refuse

#### Scenario: Many pushes at once

- **WHEN** ten pushes start with no access token
- **THEN** one token request is made

#### Scenario: A bad payload

- **WHEN** Firebase answers `INVALID_ARGUMENT`
- **THEN** the delivery fails and the device is kept

#### Scenario: An answer that is not Google's

- **WHEN** a proxy answers a send with 401, 403 or 200 and a page of its own
- **THEN** the result is `retry`, and the other pushes of the entry are still sent

#### Scenario: A registration Firebase does not find

- **WHEN** Firebase answers a send with 404 and without its code `UNREGISTERED`
- **THEN** the result is `retry`, the device is kept, and the other pushes of the entry are still sent

### Requirement: The OneSignal adapter

`@relkit/onesignal` SHALL send one request per user by external ID with `fetch`, or one per audience. An
accepted answer with an empty or a missing message ID SHALL be `gone`. `./client` SHALL export
`oneSignalWeb`, which signs the browser in and out of OneSignal and registers no device with RelKit.

#### Scenario: A user without a subscription

- **WHEN** OneSignal answers 200 with an empty `id` or with none
- **THEN** the delivery is skipped and nothing is retried

#### Scenario: A wrong app key

- **WHEN** OneSignal answers 403 for a key that may not send
- **THEN** the result is `refused` with scope `connection`; a 403 that names the app's plan has scope
  `message`

#### Scenario: OneSignal asks to wait

- **WHEN** OneSignal answers 429 with `Retry-After: 30`
- **THEN** the result is `retry` with thirty seconds

### Requirement: The OneSignal adapter keeps groups, stops messages and forgets users

`@relkit/onesignal` SHALL keep a group as a tag of the user, SHALL delete the user for `forget`, SHALL stop a
message for `cancel`, and SHALL sign identity tokens with ES256 and WebCrypto. Where OneSignal checks tokens
it SHALL authorise its calls to user endpoints with a token for that user. A `join` for a user OneSignal
does not know SHALL create that user with the tag.

#### Scenario: A user who never turned push on

- **WHEN** a user OneSignal does not know is added to a group
- **THEN** the adapter creates the user at OneSignal with the external ID, the tag and no subscription, and
  a push to the group reaches the browser that signs in as that user later

#### Scenario: A message is stopped

- **WHEN** a `cancel` call reaches OneSignal for a message it still holds
- **THEN** OneSignal's cancel-message call is made with that message's ID, and the delivery ends as `sent`

#### Scenario: A signed token

- **WHEN** the adapter signs a token for the user `u1`
- **THEN** it is an ES256 token whose `iss` is the app ID, whose `identity.external_id` is `u1` and whose
  `exp` is at most ten minutes ahead

#### Scenario: A tag while OneSignal checks tokens

- **WHEN** the entry has an identity key, OneSignal checks tokens and a user joins a group
- **THEN** the update-user call is authorised with a token for that user
