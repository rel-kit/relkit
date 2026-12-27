# provider-authoring-kit Specification

## Purpose

Defines the public kit that lets people outside the core team write RelKit providers and adapters that
behave like first-party ones.

## Requirements

### Requirement: Provider author guide and starter

RelKit SHALL publish a provider-author guide and a starter package that builds, tests and packs a
working provider.

#### Scenario: Starter passes

- **WHEN** an author creates a provider from the starter and runs its tests
- **THEN** the tests pass and the packed provider installs into a RelKit app

### Requirement: Email adapter guide and starter

RelKit SHALL publish a second guide, "Author an email adapter", and an email provider starter beside the
provider starter: an in-memory email adapter with its authoring and runtime entries, every operation of the
email adapter contract, and the email conformance suite wired in. The email guide SHALL say that every
variable an adapter reads needs an option that takes an environment binding, and why: two entries of one
adapter cannot be declared without it.

#### Scenario: The email starter passes

- **WHEN** an author copies the email provider starter and runs its tests, its build and its pack
- **THEN** every case of the email conformance suite passes, and the packed adapter installs into a RelKit
  application that sends an email through it

#### Scenario: The email guide is enough

- **WHEN** an author follows "Author an email adapter" from the starter to a packed adapter
- **THEN** each step names its file and its check, and no step needs RelKit's repository

### Requirement: Public conformance suites

The jobs, events, cache, buckets, realtime, email and push conformance suites, including failure
injection, SHALL be published through `@relkit/testing` for provider authors.

#### Scenario: Third-party cache provider

- **WHEN** an author runs the cache conformance suite against their provider
- **THEN** it reports pass or fail per case, using the same cases as first-party providers

#### Scenario: Third-party email adapter

- **WHEN** an author runs the email conformance suite against their adapter
- **THEN** it reports each case as passed, failed or not applicable, using the same cases as `@relkit/resend`

#### Scenario: Third-party push adapter

- **WHEN** an author runs the push conformance suite against their adapter
- **THEN** it runs the cases of the targets and the operations the adapter declares, with the author's stub
  answers and no provider account, using the same cases as `@relkit/fcm`

### Requirement: Same approach for adapters

Runtime, deploy-target and agent adapters SHALL be specified by public interfaces with conformance
suites, in the same way as providers.

#### Scenario: Agent adapter conformance

- **WHEN** an author writes a new agent adapter
- **THEN** they can run the shared agent conformance suite against it

### Requirement: Stable provider contract

The provider contract that the kit documents SHALL be Core and SHALL follow the stability policy.

#### Scenario: Provider contract change after 1.0

- **WHEN** the provider contract changes incompatibly in 1.x
- **THEN** the change ships in a minor or major release with an upgrade guide section, and with a migration
  when provider code has to change

### Requirement: The email adapter contract is public and Labs

The email adapter contract SHALL be the entry `relkit/emails/provider`, documented in the email adapter
guide with every operation, every capability and the error an adapter throws. It SHALL be Labs while emails
are Labs, as the one exception to the rule that the provider contract is Core, and the guide SHALL say that
it can change in any release until emails move to Core.

#### Scenario: An author reads the contract

- **WHEN** an author opens the email adapter guide
- **THEN** it lists `send` as required, `sendBatch`, `get`, `update` and `cancel` as optional with the
  capability each needs, and states that the contract is Labs

#### Scenario: The contract changes before Core

- **WHEN** the email adapter contract changes incompatibly while emails are Labs
- **THEN** the change can ship in any release, as Labs allows, with a changelog entry, and the email starter
  and the three first-party adapters are updated in the same change

### Requirement: Prepared email adapters have a sheet

For each email provider that RelKit names and has not built, the repository SHALL hold an adapter sheet
under `docs/specs/email-adapters/`. A sheet SHALL fix the package, the factory, the adapter id, the
variables and the option that names each variable, and SHALL give the endpoint and authentication, the provider's field for each option of `send`,
each capability with the endpoint behind it, the limits, the known traps, the source links and the checks
that accept the adapter.

#### Scenario: The four prepared providers

- **WHEN** this change is complete
- **THEN** `docs/specs/email-adapters/` holds one sheet each for Postmark, SendGrid, Mailgun and Brevo

#### Scenario: A contributor builds from a sheet

- **WHEN** a contributor builds `@relkit/postmark` from its sheet and the email starter
- **THEN** the sheet answers every naming and mapping question, and the adapter is accepted when the email
  conformance suite and the sheet's checks pass

#### Scenario: A sheet is retired

- **WHEN** a prepared adapter ships
- **THEN** its sheet is removed, its facts live in the adapter's tests and its documentation page, and the
  adapter joins the CLI's table of email providers

### Requirement: A prepared adapter is not published before it is built

RelKit SHALL NOT publish a package for an email adapter that is not built, and `relkit add email` SHALL NOT
offer it as a `--provider` value. The names a sheet fixes SHALL be used when the adapter ships.

#### Scenario: A provider that is prepared only

- **WHEN** a developer runs `relkit add email welcome --provider mailgun` before `@relkit/mailgun` ships
- **THEN** the command fails before any write, lists the shipped providers, and points to the email adapter
  guide

### Requirement: Push adapter guide, starter and sheets

The project SHALL publish the guide "Author a push adapter" and a starter that passes the push conformance
suite as written. Novu and Web Push SHALL each have a sheet with names, endpoints, field mapping, outcomes,
what the contract would have to gain, and acceptance checks. Neither SHALL be published or offered by the CLI
before it is built.

#### Scenario: From the starter

- **WHEN** a contributor copies the push starter and runs its tests
- **THEN** they pass without a network

#### Scenario: A sheet names what is missing

- **WHEN** a contributor opens the Novu sheet
- **THEN** it says that hosted templates need an addition to the contract, and which
