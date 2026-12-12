## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: A feature without its store fails the check

`relkit check` SHALL fail with `RELKIT_APP_STORE_REQUIRED` for each used feature without its store, naming
the feature and the key to add, so that `relkit dev` and `relkit build` stop on it. No local provider SHALL
stand in for a missing store. The local email outbox of `relkit dev` SHALL be the one local stand-in: an
email entry is not a store, and "Development sends emails to the local outbox" specifies it.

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
