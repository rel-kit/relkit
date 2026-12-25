# realtime Specification

## Purpose

Defines realtime channels: typed partitions and events, authorization checked on the server
for every frame, acknowledged publication, replay after a reconnect, lease-based presence and
enforced limits, held to one conformance suite on the local and Redis providers.

## Requirements

### Requirement: Channels are declared with typed partitions and events

A realtime channel SHALL be declared with `defineChannel`: a stable `id`, a `params` schema that identifies a partition, and an `events` map from event names to payload schemas. The declaration SHALL be the source of the types of `context.channels.<name>` and of the generated client registry. An empty `events` map SHALL be accepted only for a channel that declares presence.

#### Scenario: A function publishes to a declared channel

- **WHEN** a function declares a channel under `dependencies.channels` and calls `context.channels.<name>.trigger(params, event, payload)`
- **THEN** the event name and the payload are typed from the declaration, and an event the channel does not declare is a type error

#### Scenario: A channel without events or presence

- **WHEN** a channel declares an empty `events` map and no `presence`
- **THEN** the declaration is refused with a validation error

### Requirement: Browser access is decided on the server for each partition

A channel without `client` SHALL be usable by backend code only and SHALL be absent from the generated client registry. A channel with `client: { public: true }` SHALL accept any client that can reach the application. A channel with `client: { authorize }` SHALL accept a subscription only when the guard passes for the validated parameters and the trusted server context. Any failure of the guard SHALL deny access.

#### Scenario: The guard cannot answer

- **WHEN** a client subscribes to a protected partition and the guard throws, times out, returns a malformed result or finds no session
- **THEN** the subscription is refused and no event of the partition is sent

#### Scenario: A backend-only channel

- **WHEN** a channel omits `client`
- **THEN** the generated client registry has no entry for it and a subscribe call that names it is refused

#### Scenario: A known channel ID is not access

- **WHEN** a client that the guard denies subscribes with a valid channel ID, valid parameters and a checkpoint
- **THEN** the subscription is refused

### Requirement: Authorization is checked again for every frame

RelKit SHALL keep no authorization grant. It SHALL run the channel's guard, for the exact application, identity, session, tenant, channel and partition, when a client subscribes, reconnects or replays, for every page it reads, for every retained record it sends and for every frame it sends.

#### Scenario: A long-lived connection

- **WHEN** a subscription stays open and an event is appended to its partition
- **THEN** the guard runs again before the event is sent

### Requirement: A denied check ends the subscription

When the guard denies an open subscription, RelKit SHALL end it with the `NOT_FOUND` error at its next read, at the latest when its 15-second wait for new events ends, SHALL send no event appended after the denial, SHALL release its presence lease, and SHALL refuse a later subscription whose guard denies, whatever checkpoint it carries. Frames that were authorized and sent before the denial MAY still reach the client.

#### Scenario: Access is withdrawn while a client is connected

- **WHEN** the guard starts to deny a principal that holds an open subscription and an event is appended
- **THEN** the event does not reach the subscription, the subscription ends with `NOT_FOUND`, and its presence lease is gone

#### Scenario: A checkpoint from an earlier session

- **WHEN** a client subscribes with a checkpoint that was issued to another session
- **THEN** the checkpoint is refused and the client receives a typed gap

### Requirement: The connection origin is checked before a channel is opened

A WebSocket upgrade from a browser SHALL be accepted only when its `Origin` is the application's own or one named in `RELKIT_ALLOWED_ORIGINS`; any other origin SHALL be refused with 403 and the `origin-denied` Problem. In production an upgrade without `Origin` SHALL be refused in the same way. Every subscribe call on an accepted connection SHALL still pass the access check of its channel.

#### Scenario: A refused origin

- **WHEN** a browser on an origin that is not allowed requests the upgrade
- **THEN** the answer is 403 with the `origin-denied` Problem and no channel is opened

### Requirement: Publication is validated and acknowledged as an append

`trigger()` SHALL validate the partition parameters and the payload before it appends the event. The confirmation SHALL carry the event ID, the checkpoint, the provider profile and epoch, and whether the request was a duplicate. `accepted: true` SHALL mean that the provider stored the append and its confirmation atomically, and SHALL NOT mean that a subscriber received the event.

#### Scenario: An invalid payload

- **WHEN** a payload does not match the event's schema
- **THEN** nothing is appended and the call fails with a validation error

#### Scenario: A subscriber disconnects after the append

- **WHEN** an event is accepted and a subscriber disconnects before it is sent
- **THEN** the publisher's confirmation is unchanged, and the subscriber recovers by the channel's replay policy

### Requirement: A publication is repeated only with an idempotency key

With an `idempotencyKey`, a repeated publication of the same channel, partition, event and payload within 24 hours SHALL return the original confirmation, and the same key with other content SHALL fail. RelKit SHALL never retry a publication on its own.

#### Scenario: A retried publication

- **WHEN** a function publishes twice with the same `idempotencyKey` and the same content
- **THEN** one event is appended and the second call returns the first confirmation, marked as a duplicate

#### Scenario: A key reused for other content

- **WHEN** a function publishes another payload with a key it used before
- **THEN** the call fails and nothing is appended

### Requirement: A subscription starts at the live tail and replays after a reconnect

A fresh subscription SHALL start at the live tail and report `caughtUp` without replaying retained history. A reconnect to a channel that declares `replay` SHALL authorize again and deliver the records after the last applied checkpoint, within `retentionMs` and `maxEvents`. An event appended while a subscriber moves from replay to the live tail SHALL be delivered once.

#### Scenario: A brief disconnect with replay

- **WHEN** a subscriber of a channel with replay reconnects within the retention window
- **THEN** it receives every event appended since its checkpoint, in order, and then reports `caughtUp`

#### Scenario: An event during the handoff

- **WHEN** an event is appended while a subscriber finishes replay and attaches to the live tail
- **THEN** the subscriber receives it exactly once

### Requirement: A checkpoint that cannot be continued is a gap

When replay cannot continue from a checkpoint, RelKit SHALL report a typed gap and start a new live tail. It SHALL NOT answer with an empty replay.

#### Scenario: The channel declares no replay

- **WHEN** a subscriber of a channel without `replay` reconnects
- **THEN** it receives a gap and then reports `caughtUp` on a new live tail

#### Scenario: The provider's state was reset

- **WHEN** a subscriber reconnects with a checkpoint from an earlier provider epoch
- **THEN** it receives a typed gap

#### Scenario: The retention expired

- **WHEN** a subscriber reconnects with a checkpoint older than the channel's `retentionMs`
- **THEN** it receives a typed gap

### Requirement: Presence is declared and lease based

A channel SHALL expose no presence unless it declares it. `presence: "count"` SHALL expose a connection count with its freshness. A lease SHALL end on unsubscribe, on expiry without renewal and when a denied check ends its subscription. `getPresence()` SHALL have no side effect: it SHALL NOT subscribe, acquire or renew a lease, or change a count.

#### Scenario: A tab crashes

- **WHEN** a subscriber stops renewing its lease without unsubscribing
- **THEN** its connection leaves the count when the lease expires

#### Scenario: A backend read

- **WHEN** a function calls `getPresence()` on a partition
- **THEN** the connection and member counts are the same before and after the call

### Requirement: Member presence exposes only public information

Member presence SHALL be accepted only on a protected channel. Each member's information SHALL be derived on the server from trusted context and SHALL match the declared `member` schema. A member SHALL be identified by an opaque ID that is stable within its scope, and the ID of the authentication provider SHALL never be exposed.

#### Scenario: Two tabs of one member

- **WHEN** one signed-in member opens a member-presence partition in two tabs
- **THEN** presence reports two connections and one member

#### Scenario: Member presence on a public channel

- **WHEN** a channel with `client: { public: true }` declares member presence
- **THEN** the declaration is refused with a validation error

### Requirement: Limits are enforced without evicting unrelated work

RelKit SHALL enforce limits on the encoded size of an event, retained bytes, active partitions, live connections, presence members and the idempotency window. A publication that exceeds a limit SHALL reject with an error whose `code` names the limit, and the route that published decides its own response. RelKit SHALL NOT evict unexpired events of another partition to admit a new event or partition.

#### Scenario: Retention is full

- **WHEN** an append would exceed the retained bytes the provider allows
- **THEN** the append rejects with the code `REALTIME_PROVIDER_OVERLOADED` and the retained events of other partitions are unchanged

### Requirement: The realtime endpoints answer a limit with 429 or 503

On the subscribe and presence endpoints, a limit a provider reports for one principal (`REALTIME_PRINCIPAL_OVERLOADED`) SHALL be answered with 429, and the capacity of the application or the provider (`REALTIME_PROVIDER_OVERLOADED`) with 503, each as a typed error that carries its code. Any other provider failure SHALL stay an internal error.

#### Scenario: Capacity is full when a client subscribes

- **WHEN** the provider refuses a subscription's presence lease because its capacity is full
- **THEN** the subscribe call fails with 503 and the code `REALTIME_PROVIDER_OVERLOADED`

#### Scenario: A principal's limit

- **WHEN** the provider reports `REALTIME_PRINCIPAL_OVERLOADED` for a subscribe or a presence read
- **THEN** the call fails with 429 and that code

### Requirement: Providers pass one conformance suite

Every realtime provider SHALL pass the realtime conformance suite published in `@relkit/testing`. Each provider SHALL expose an epoch that changes when its retained state is lost or replaced. With a provider shared between instances, an event appended through one instance SHALL reach the subscribers of every instance.

#### Scenario: Two instances on Redis

- **WHEN** two instances of an application use one `cache` entry and one of them appends an event
- **THEN** a subscriber connected to the other instance receives it

#### Scenario: Conformance run

- **WHEN** the conformance suite runs against the local provider and the Redis provider
- **THEN** every case passes on Bun, Node 22 and Node 24

### Requirement: The React hooks are typed from the generated registry

`useChannel` and `useRealtime` SHALL accept only the channel names, parameters and event names of the generated client registry, and SHALL type each payload and the presence result from the channel's declaration. Equivalent subscriptions SHALL share one transport subscription. After a change of identity or session, a hook SHALL abort its subscription and ignore frames that arrive for the previous one.

#### Scenario: A misspelled event

- **WHEN** a component passes a handler for an event the channel does not declare
- **THEN** the component does not type-check

### Requirement: Realtime is Core on the Redis provider

Channels, publication, access, replay, presence, the React hooks and the Redis provider SHALL be Core. The exports of `relkit/realtime` SHALL be the ones an application or a provider package uses.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** the `realtime` area of `relkit` is Core, none of its source files carries `@experimental`, and its guides carry no Labs badge

### Requirement: A channel guard has a typed context

The second argument of a channel's `authorize` guard SHALL be typed: it SHALL carry the request and the
`auth` client the runtime passes today. `defineChannel` SHALL accept `dependencies`, as lists of names,
beside `client`, and the guard's context SHALL then also carry a typed client for each. Calls through
those clients SHALL run with the identity `system`. A guard that declares nothing SHALL behave as
before.

#### Scenario: A guard reads the session

- **WHEN** a guard awaits `context.auth.getSession()` without a cast
- **THEN** it type-checks and returns the session of the connecting client

#### Scenario: A guard reads the database

- **WHEN** a guard whose channel declares `databases: ["database"]` awaits a count on
  `context.database.orders`
- **THEN** the query runs for the subscription and again for every frame, as the guard does

#### Scenario: A guard throws

- **WHEN** a declared client's call fails inside the guard
- **THEN** access is denied, as for any other failure of the guard

### Requirement: Channel event keys are camelCase

A key of a channel's `events` map SHALL be camelCase. A key with `-`, `_` or `.` SHALL keep working as
written, for publishers and for subscribed clients, and SHALL be reported as `RELKIT_ID_FORMAT`, at the
level of `check.idFormat`. `relkit migrate` SHALL keep such a key and SHALL rename it only with
`--accept-identity-change`.

#### Scenario: A dotted event key

- **WHEN** a channel keeps `events: { "status.changed": schema }`
- **THEN** publishing and subscribing work as before, and `relkit check` reports `RELKIT_ID_FORMAT` at
  that key and names `statusChanged`

#### Scenario: A camelCase event key

- **WHEN** a channel declares `events: { statusChanged: schema }`
- **THEN** a function publishes with `trigger(params, "statusChanged", payload)` and nothing is reported

#### Scenario: A migration without the flag

- **WHEN** `relkit migrate --write` runs on a channel with `events: { "status.changed": schema }`
- **THEN** the key is left as written and listed with what is keyed by it

#### Scenario: A migration with the flag

- **WHEN** `relkit migrate --write --accept-identity-change` runs on that channel
- **THEN** the key becomes `statusChanged` in the channel and in every `trigger` and client call that
  names it

### Requirement: A channel hook can wait

`useChannel` SHALL accept `enabled`, true by default. While it is false the hook SHALL open no subscription,
and turning it false SHALL close the one it has.

#### Scenario: A parameter that is not known yet

- **WHEN** a component calls `useChannel` with `enabled: userId !== undefined` before it knows the user
- **THEN** no subscription is opened until it does

### Requirement: Only partitions in use take capacity

A provider SHALL count a partition towards `maxPartitions` only while it holds an unexpired event or a live
lease. An append SHALL remove expired partitions in bounded work. A provider SHALL still refuse a new
partition when that many are in use.

#### Scenario: Many partitions that were used once

- **WHEN** `maxPartitions` partitions each had one event, all expired, and an event is appended to a new one
- **THEN** the event is accepted

#### Scenario: A real overload

- **WHEN** `maxPartitions` partitions hold unexpired events and an event is appended to a new one
- **THEN** it is refused as overloaded

#### Scenario: A checkpoint of a removed partition

- **WHEN** a client resumes from a checkpoint older than the last event of a partition that was removed
- **THEN** the provider answers a gap, and not that nothing happened

### Requirement: Other partitions do not expire a checkpoint

A provider SHALL answer `expired` for a checkpoint only when an event of that partition after it is gone, or
when the partition itself was removed because all its events had expired. An event of another partition SHALL
NOT change what a subscriber of an empty partition receives.

#### Scenario: A quiet partition

- **WHEN** a client subscribes to a partition without events, another partition receives one, and then its own
  partition receives its first
- **THEN** the client receives that event and no gap
