# Spec Delta

## ADDED Requirements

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
