# Spec Delta

## ADDED Requirements

### Requirement: Inspector presents imported services

The Inspector SHALL mark an imported service as imported and SHALL show its package, version and
export, each requirement with the entry it is bound to, each variable by name without its value, each
hook with whether the application implements it or the default applies, and its props.

#### Scenario: A service page

- **WHEN** a developer opens the service `payments`, imported from `relkit-moyasar` 1.2.0
- **THEN** the page shows an "Imported" badge, `relkit-moyasar@1.2.0`, the export `moyasar`, and
  `cache → requests`, `storage → receipts`, `database → database`

#### Scenario: A hook with a default

- **WHEN** the import does not implement `describePayment`
- **THEN** the hook is listed as "default"

#### Scenario: An imported entity

- **WHEN** a developer opens the entity `paymentsPayments`
- **THEN** it is marked read-only for the application and names the import that owns it

#### Scenario: A hook call in a trace

- **WHEN** a developer opens the trace of a request that ran `payments.createPayment`
- **THEN** the hook call appears as a child span named `payments.getCustomer`

### Requirement: A service's own middleware shows where it is mounted

The Inspector SHALL list the middleware a service owns on its service page, with each path a
middleware file mounts it at, or "not mounted".

#### Scenario: An import's middleware is off

- **WHEN** the import `analytics` has `track` and no middleware file mounts it
- **THEN** its service page lists `analytics.track` as not mounted
