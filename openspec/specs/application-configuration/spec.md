# application-configuration Specification

## Purpose

Defines the stores and providers of `defineApp`: the `database`, `cache`, `storage` and `providers` keys, the
entry each feature uses and how it is chosen, the variables each entry reads, and the check errors for a
missing store or a removed spelling.

## Requirements

### Requirement: Application stores and providers

`defineApp` SHALL accept `database`, `cache`, `storage` and `providers`, each an object whose keys name its
entries. It SHALL NOT accept `bucket`, `jobs`, `event`, `realtime`, `agent-state`, `model` or `defaults`, nor a
bare connection in place of an object, nor a `docker()` or local provider as an entry.

#### Scenario: Three stores

- **WHEN** an application declares `database: { default: postgres() }`, a `cache` and a `storage` entry
- **THEN** it compiles, and each entry is known by its key

#### Scenario: A removed key

- **WHEN** an application declares `realtime`
- **THEN** type checking and `relkit check` report the key and name `cache`

#### Scenario: A bare connection

- **WHEN** an application declares `cache: redis()`
- **THEN** type checking reports it and shows `cache: { default: redis() }`

### Requirement: Features use the entry of their kind

The database service, jobs, schedules and durable event functions SHALL use `database`; caches, realtime
channels and agent state SHALL use `cache`; buckets SHALL use `storage`; agents SHALL use a model in `providers`.
Bindings SHALL be created only for features the graph uses.

#### Scenario: One Redis serves three features

- **WHEN** an application with one `cache` entry has a cache, a channel and an agent
- **THEN** all three use that Redis and the configuration names it once

#### Scenario: A feature is not used

- **WHEN** an application with a `cache` entry has no agent
- **THEN** no agent-state binding is built

### Requirement: Providers hold job services and models

`providers` SHALL accept job services and models as named entries, including third-party job adapters. A
job service SHALL come before the database for jobs: the only listed job service SHALL run every job that names
no connection. No other feature SHALL move to a job service. When a job service takes such jobs beside a
Postgres `database` entry, `relkit check` and startup SHALL print one line that names the entry that runs
them; the line is not a warning and fails nothing.

#### Scenario: One job service is listed

- **WHEN** `providers` holds `inngest()` beside a Postgres `database`
- **THEN** jobs run on Inngest and events stay on the database

#### Scenario: A job service is added to an application with Postgres jobs

- **WHEN** `providers` gains `inngest: inngest()` beside `database: { default: postgres() }` and a job names
  no connection
- **THEN** `relkit check` and startup print that jobs without a connection run on `providers.inngest`, not on
  `database.default`

#### Scenario: A job stays on the database

- **WHEN** a job names `connection: "default"` beside a listed job service
- **THEN** that job runs on the database entry `default`

#### Scenario: A service without scheduling

- **WHEN** a scheduled job would run on a service that offers no schedules
- **THEN** `relkit check` fails and names the job and the service

### Requirement: Job entries have distinct keys

A job service in `providers` and a Postgres entry in `database` SHALL NOT share a key, whether or not the
application has jobs, because `connection` on a job names either one. `relkit check` SHALL fail with
`RELKIT_APP_ENTRY_NAME_CONFLICT` and name both entries. Other entries of different kinds MAY share a key.

#### Scenario: A job service and Postgres share a key

- **WHEN** an application declares `database: { default: postgres() }` and `providers: { default: inngest() }`
- **THEN** the check fails, names `database.default` and `providers.default`, and says to rename the job service

#### Scenario: The shared key is not a conflict

- **WHEN** `providers.default` is a model, or `database.default` is `sqlite()`
- **THEN** the check accepts the shared key

### Requirement: One selection rule

A feature SHALL use the entry its `connection` names; else the entry `default` that can serve it; else
the only entry that can. Otherwise `relkit check` SHALL fail with `RELKIT_CONNECTION_REQUIRED` and list
the names. Using the entry `default` SHALL NOT be reported. The rule SHALL be the same for `database`,
`cache`, `storage` and every category of `providers`. An agent SHALL select its model entry with
`connection` and its state store with `state`, by the same rule. A feature of an imported service SHALL
use the entry its import names for that kind, or for the feature's logical label, before any other
step of the rule.

#### Scenario: A named entry

- **WHEN** `cache` has `default` and `live`, and a channel has `connection: "live"`
- **THEN** the channel uses `live` and every feature without a name uses `default`

#### Scenario: One entry

- **WHEN** `providers.email` has the one entry `transactional` and an email names no connection
- **THEN** the email is sent through `transactional` and nothing is reported

#### Scenario: The default entry

- **WHEN** `providers.email` has `default` and `marketing`, and an email names no connection
- **THEN** the email is sent through `default` and nothing is reported

#### Scenario: The default cannot serve the feature

- **WHEN** `database` is `{ default: sqlite(), work: postgres() }` and a job names no connection
- **THEN** the job uses `work`, and nothing is reported

#### Scenario: No choice is possible

- **WHEN** two entries can serve a feature, none is keyed `default` and the feature names none
- **THEN** `relkit check` fails with `RELKIT_CONNECTION_REQUIRED` and lists both names

#### Scenario: An import names its cache

- **WHEN** `cache` has `default` and `requests`, and the import `payments` has `cache: "requests"`
- **THEN** every cache of `payments` uses `requests` and the application's own caches use `default`

#### Scenario: An import names nothing

- **WHEN** `cache` has `default` and `requests`, and the import `payments` has no `cache` key
- **THEN** every cache of `payments` uses `default` and nothing is reported

#### Scenario: An import maps labels

- **WHEN** the export's caches carry the labels `idempotency` and `rates`, and the import has
  `cache: { idempotency: "requests", rates: "timeline" }`
- **THEN** each cache of the import uses the entry its label maps to

### Requirement: Variable names come from the entry key

`postgres()`, `redis()`, `s3()`, `sqlite()`, `mysql()` and `mongo()` SHALL work with no options. The entry
`default` SHALL read the plain names: `DATABASE_URL`, `DATABASE_PATH` for `sqlite()`, `MYSQL_URL` for
`mysql()`, `MONGO_URL` for `mongo()`, `REDIS_URL` and `S3_*`. Any other key of `database`, `cache` or
`storage` SHALL read `<KEY>_<NAME>`, `<KEY>` being the key in upper snake case, and then the plain name: a
named `mysql()` entry reads `<KEY>_MYSQL_URL` then `MYSQL_URL`, and a named `mongo()` entry `<KEY>_MONGO_URL`
then `MONGO_URL`; neither falls back to `DATABASE_URL`. Keys that give one `<KEY>` SHALL fail with
`RELKIT_APP_ENTRY_NAME_CONFLICT`. An option SHALL replace a name.

#### Scenario: The default entry

- **WHEN** an application declares `cache: { default: redis() }`
- **THEN** the connection reads `REDIS_URL`

#### Scenario: A named entry with its own variable

- **WHEN** `cache` has `live: redis()` and `LIVE_REDIS_URL` is set
- **THEN** `live` uses it

#### Scenario: A key with a hyphen

- **WHEN** `storage` has `agent-workspace: s3()`
- **THEN** the connection reads `AGENT_WORKSPACE_S3_BUCKET`, else `S3_BUCKET`, and the same for the other S3 names

#### Scenario: Two keys give one prefix

- **WHEN** `cache` has `live-feed` and `live_feed`
- **THEN** `relkit check` fails with `RELKIT_APP_ENTRY_NAME_CONFLICT` and names both keys

#### Scenario: SQLite beside Postgres

- **WHEN** `database` is `{ default: sqlite(), work: postgres() }`
- **THEN** `default` reads `DATABASE_PATH`, and `work` reads `WORK_DATABASE_URL`, else `DATABASE_URL`

#### Scenario: A MySQL entry

- **WHEN** `database` is `{ default: mysql(), reports: mysql() }`
- **THEN** `default` reads `MYSQL_URL`, and `reports` reads `REPORTS_MYSQL_URL`, else `MYSQL_URL`

#### Scenario: A MongoDB entry beside Postgres

- **WHEN** `database` is `{ default: postgres(), documents: mongo() }` and `DOCUMENTS_MONGO_URL` is unset
- **THEN** `documents` reads `MONGO_URL` and never `DATABASE_URL`

### Requirement: Startup names the variable of each entry

Startup SHALL print the variable each entry used, SHALL stop with `RELKIT_STORAGE_SHARED_BUCKET` when
two `storage` entries resolve to the same endpoint and bucket, and SHALL stop with `RELKIT_DATABASE_SHARED`
when two database services open from entries that resolve to the same database: one server and database
name, or one file path. Jobs and events MAY share a database with one database service.

#### Scenario: A named entry falls back

- **WHEN** `LIVE_REDIS_URL` is unset and `REDIS_URL` is set
- **THEN** `live` uses `REDIS_URL` and startup says so

#### Scenario: Two entries, one bucket

- **WHEN** two `storage` entries resolve to the same endpoint and bucket
- **THEN** startup stops and names the variable to set

#### Scenario: Two database services, one database

- **WHEN** `database` has `default` and `analytics`, each used by a database service, `ANALYTICS_DATABASE_URL`
  is unset and both resolve to `DATABASE_URL`
- **THEN** startup stops with `RELKIT_DATABASE_SHARED`, names both entries and names `ANALYTICS_DATABASE_URL`

#### Scenario: Jobs share the service's database

- **WHEN** one Postgres entry serves a database service, jobs and events
- **THEN** startup does not stop

### Requirement: Provider entries read their own names

For an option an entry of `providers` leaves out, its adapter SHALL read the name its function documents
prefixed with the entry's key in upper snake case and, when that variable is not set, the name without a
prefix. The category SHALL NOT be part of the prefix. The entry `default` SHALL read the name without a
prefix. An option SHALL replace a name. Two entries of one function without options SHALL no longer
fail `relkit check`, since each reads its own prefixed names first. Listings of the variables an application needs
SHALL name the prefixed variable.

#### Scenario: A job service keeps its names

- **WHEN** `providers` has `inngest: inngest()` and only `INNGEST_BASE_URL` is set
- **THEN** it reads `INNGEST_BASE_URL`, as before

#### Scenario: Two job services of one kind

- **WHEN** `providers` has `a: inngest()` and `b: inngest()`, both without options
- **THEN** `relkit check` passes; `a` reads `A_INNGEST_*` and `b` reads `B_INNGEST_*`, each before the
  plain names

#### Scenario: Two entries of one adapter

- **WHEN** `providers.email` has `transactional: resend()` and `marketing: resend()`, and
  `TRANSACTIONAL_RESEND_API_KEY` and `MARKETING_RESEND_API_KEY` are set
- **THEN** each entry sends with its own key

#### Scenario: An application that was not edited

- **WHEN** `providers` has `email: resend()` and only `RESEND_API_KEY` is set
- **THEN** the entry reads `RESEND_API_KEY`, as before

#### Scenario: An option names the variable

- **WHEN** an entry is `news: resend({ apiKey: envVar.secret("NEWSLETTER_KEY") })`
- **THEN** it reads `NEWSLETTER_KEY` and no prefixed variable

### Requirement: The database service opens from the application

A database service declared with `defineDatabase({ entities })` SHALL open its connection from the `database`
entry it selects, through `connection` or the selection rule, and the entry's function (`postgres()`,
`sqlite()`, `mysql()`, `mongo()`) SHALL decide the driver. It SHALL open lazily, never during `relkit check`,
and RelKit SHALL close it once, after admitted work drains at shutdown. `defineDatabase` SHALL have no `client`
option: a `client` SHALL be a type error that names the `database` entry.

#### Scenario: Service without a client

- **WHEN** an application has a Postgres `database` entry and `defineDatabase({ entities: { users: User } })`
- **THEN** `context.database` works and the service file holds no connection code

#### Scenario: No database is declared

- **WHEN** a database service is declared and the application has no `database`
- **THEN** `relkit check` fails with `RELKIT_APP_STORE_REQUIRED` and names the key

#### Scenario: A client is passed

- **WHEN** a service passes `client` to `defineDatabase`
- **THEN** type-checking reports one error on that key and names the `database` entry

### Requirement: A feature without its store fails the check

`relkit check` SHALL fail with `RELKIT_APP_STORE_REQUIRED` for each used feature without its store, naming
the feature and the key to add, so that `relkit dev` and `relkit build` stop on it. No local provider SHALL
stand in for a missing store. The local email outbox and the local push outbox of `relkit dev` SHALL be the
only local stand-ins: an email or push entry is not a store. "Development sends emails to the local outbox" and
"Development stores pushes and sends none" specify them.

#### Scenario: Channel without a cache

- **WHEN** an application with a channel and no `cache` is checked
- **THEN** the check fails and says to add a `cache` entry

#### Scenario: Nothing needs a store

- **WHEN** an application has only routes and functions
- **THEN** it checks, runs and builds with no store declared

#### Scenario: An event without a durable function

- **WHEN** an application declares an event that no durable event function consumes
- **THEN** the event needs no store

#### Scenario: An email without an entry in development

- **WHEN** an application with an email and no email entry is checked for development
- **THEN** the check passes with the one line of the local outbox, and a bucket without `storage` in the
  same application still fails it

#### Scenario: A push without an entry in production

- **WHEN** an application with a push and no `push` entry is checked for `relkit build`
- **THEN** the check fails with `RELKIT_APP_STORE_REQUIRED` and names `providers.push`

### Requirement: Entry keys are the stored names

The keys SHALL normalize to capability profiles with the entry key as the profile name, so data written under
a name is read under the same name.

#### Scenario: A key is kept across an upgrade

- **WHEN** an application keeps its old profile name as the entry key and restarts
- **THEN** it reads the same job runs and agent threads

### Requirement: Removed spellings name their replacement

The removed `defineApp` keys, provider functions and feature props SHALL be type errors and `relkit check`
errors that name the replacement. No deprecation warning, compatibility layer or migration rule SHALL exist for
them.

#### Scenario: An old function

- **WHEN** an application uses `redisRealtime()`
- **THEN** the check fails and says that channels use `cache`

#### Scenario: An old feature prop

- **WHEN** a cache is defined with `profile`
- **THEN** type-checking reports one error on that key and names `connection`

### Requirement: Providers hold email services

`providers` SHALL accept email services as named entries, beside job services and models. An email service
SHALL serve the capability `email`, and the capability of the adapter, not the entry's key, SHALL decide
that an entry serves email. `defineApp` SHALL NOT gain a key for email, and `email` SHALL be one of the
provider capabilities an application's entries normalize into. An email SHALL select its entry by the one
selection rule. No other feature SHALL move to an email service.

#### Scenario: An email entry beside a job service

- **WHEN** an application declares `providers: { default: inngest(), email: resend() }`
- **THEN** it compiles, jobs without a connection run on `providers.default`, and emails without a connection
  are sent through `providers.email`

#### Scenario: The key does not decide the capability

- **WHEN** an application declares `providers: { mail: ses() }` and an email names no connection
- **THEN** the email is sent through `providers.mail`

#### Scenario: A top-level key is refused

- **WHEN** an application declares `email: resend()` at the top level of `defineApp`
- **THEN** type checking reports the key and shows `providers: { email: resend() }`

### Requirement: Development sends emails to the local outbox

`relkit dev` SHALL send every email to the built-in local outbox, with or without a `providers` entry that
serves `email`. `relkit check` and startup in development SHALL print one line that says emails are stored
locally and not sent and names `--send-emails`; the line is not a warning and fails nothing. With
`--send-emails`, `relkit dev` SHALL use the configured entry. The local outbox SHALL NOT be accepted as an
entry of `providers`.

#### Scenario: Development starts without an entry

- **WHEN** `relkit dev` starts an application that defines an email and has no email entry
- **THEN** it starts and prints that emails go to the local outbox

#### Scenario: Development starts with an entry

- **WHEN** `relkit dev` starts an application with `providers: { email: resend() }`
- **THEN** it starts, prints that emails go to the local outbox, and names `--send-emails`

#### Scenario: The flag without an entry

- **WHEN** `relkit dev --send-emails` starts an application that defines an email and has no email entry
- **THEN** it fails before start and names the `providers` key that needs an entry

### Requirement: Email entries need their variables where they send

An email entry's variables SHALL be required wherever the entry sends: under `relkit start`, in the image
`relkit docker` builds, and under `relkit dev --send-emails`. `relkit dev` without the flag SHALL NOT require
them.

#### Scenario: Email entries read their own variables

- **WHEN** an application declares `providers: { email: resend() }` and starts with `relkit start` without
  `RESEND_API_KEY`
- **THEN** startup fails and names `RESEND_API_KEY` and `providers.email`

#### Scenario: Development without the key

- **WHEN** the same application starts with `relkit dev` without `RESEND_API_KEY`
- **THEN** it starts

#### Scenario: The flag needs the key

- **WHEN** the same application starts with `relkit dev --send-emails` without `RESEND_API_KEY`
- **THEN** startup fails and names `RESEND_API_KEY` and `providers.email`

### Requirement: Each check rule has one level

`defineApp` SHALL accept, under `check`, one level per rule, `"off"`, `"warn"` or `"error"`:
`deprecated`, `idFormat`, `nameCollision`, `unusedErrors`, `dependencyUnused`, `handleInHandler` and
`handleOutsideStartup`. The defaults SHALL be `"warn"`, except `unusedErrors` and `handleOutsideStartup`,
which are `"off"`, and `idFormat`, which follows `deprecated`. A level SHALL NOT change what runs. A
boolean for `unusedErrors` SHALL keep working with a deprecation warning.

#### Scenario: Strict mode finds an older form

- **WHEN** an application sets `check: { deprecated: "error" }` and one function declares
  `dependencies: { cache: { prices } }`
- **THEN** `relkit check` fails with that form's `RELKIT_DEPRECATED_*` code at that function

#### Scenario: The default

- **WHEN** an application does not set `check`
- **THEN** the same function is a warning and the check passes

#### Scenario: A dependency uses an older form

- **WHEN** a package in `node_modules` uses a deprecated form
- **THEN** no level fails the application for it

#### Scenario: A rule is turned off

- **WHEN** an application sets `check: { handleInHandler: "off" }` and a handler calls `getRelkit()`
- **THEN** `relkit check` reports nothing for that call

#### Scenario: Strict, with one stored ID kept

- **WHEN** an application sets `check: { deprecated: "error", idFormat: "warn" }` and one event keeps an
  ID a word cannot express
- **THEN** that event is a warning and every other deprecated form fails the check

#### Scenario: The earlier boolean

- **WHEN** an application keeps `check: { unusedErrors: true }`
- **THEN** it behaves as `"warn"` and `relkit check` reports a deprecation that names the level

### Requirement: Providers are grouped by category

`providers` SHALL accept the categories `ai`, `jobs`, `email` and `push`, each an object whose keys name its
entries. An adapter in a category it does not serve SHALL be a type error and SHALL fail `relkit check`
with `RELKIT_PROVIDER_CATEGORY`. An entry's key SHALL remain its stored name. The earlier flat map SHALL
keep working and SHALL be reported as `RELKIT_DEPRECATED_PROVIDER_MAP`. One `providers` object SHALL use
one form.

#### Scenario: Three categories

- **WHEN** an application declares `providers: { ai: { smart: langchainModel({ … }) }, jobs: { inngest:
inngest() }, email: { transactional: resend(), marketing: useSend() } }`
- **THEN** it compiles, and each entry is known by its key within its category

#### Scenario: An adapter in the wrong category

- **WHEN** an application declares `providers: { email: { main: inngest() } }`
- **THEN** type-checking reports one error on that entry, and `relkit check` fails with
  `RELKIT_PROVIDER_CATEGORY` and names `jobs`

#### Scenario: The earlier flat map

- **WHEN** an application keeps `providers: { default: inngest(), email: resend() }`
- **THEN** jobs and emails use the entries they used before, and `relkit check` reports
  `RELKIT_DEPRECATED_PROVIDER_MAP` once, with the category form of the same entries

#### Scenario: The two forms together

- **WHEN** `providers` holds an adapter under one key and a category under another
- **THEN** type-checking reports an error and `relkit check` names both keys

#### Scenario: A push entry

- **WHEN** an application declares `providers: { push: { default: fcm() } }`
- **THEN** it compiles, and a push without a connection is sent through that entry

#### Scenario: A push adapter in the earlier flat map

- **WHEN** an application writes `providers: { push: fcm() }`
- **THEN** it works as the earlier form does and is reported as `RELKIT_DEPRECATED_PROVIDER_MAP`

### Requirement: Invented configuration keys are camelCase

An entry key of `database`, `cache`, `storage` or a category of `providers` SHALL be camelCase. A key
with `-`, `_` or `.` SHALL keep working as written and SHALL be reported as `RELKIT_ID_FORMAT`, at the
level of `check.idFormat`. `relkit migrate` SHALL NOT rewrite such a key, because the key is the name
its data is stored under.

#### Scenario: A hyphenated entry key

- **WHEN** an application declares `storage: { "agent-workspace": s3() }`
- **THEN** the entry works and reads `AGENT_WORKSPACE_S3_*` as before, and `relkit check` reports
  `RELKIT_ID_FORMAT` and says that objects are stored under that name

### Requirement: Push entries need their variables where they send

A push entry's variables SHALL be required under `relkit start`, in the image `relkit docker` builds and under
`relkit dev --send-push`, and SHALL NOT be required under `relkit dev` without the flag.

#### Scenario: Development without keys

- **WHEN** `relkit dev` starts an application with `providers: { push: { default: fcm() } }` and no Firebase
  variable
- **THEN** it starts

#### Scenario: Production without keys

- **WHEN** `relkit start` runs the same application
- **THEN** startup fails and names each missing variable and `providers.push`

#### Scenario: A OneSignal entry without its identity key

- **WHEN** `relkit start` runs an application with `providers: { push: { default: onesignal() } }`, the app
  ID and the API key, and no `ONESIGNAL_IDENTITY_KEY`
- **THEN** startup fails and names that variable, and with `onesignal({ identityKey: false })` it starts
