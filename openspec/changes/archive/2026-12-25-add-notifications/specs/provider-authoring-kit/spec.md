## MODIFIED Requirements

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

## ADDED Requirements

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
