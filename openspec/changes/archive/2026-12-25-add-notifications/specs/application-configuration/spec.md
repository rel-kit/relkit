## MODIFIED Requirements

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

## ADDED Requirements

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
