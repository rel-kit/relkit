## ADDED Requirements

### Requirement: Push adapters are optional packages

`@relkit/fcm` and `@relkit/onesignal` SHALL be published under the shared version, SHALL depend on `relkit`
only and SHALL be marked Labs. Each SHALL have the entries `.`, `./runtime` and `./client`. `firebase` SHALL be
an optional peer of `@relkit/fcm` that only `./client` imports. An application without push SHALL install
neither.

#### Scenario: A server without the browser SDK

- **WHEN** an application installs `@relkit/fcm` without `firebase` and sends a push
- **THEN** it works

### Requirement: Notification entries of relkit

`relkit` SHALL publish `relkit/notifications` and `relkit/notifications/provider`, and the built-in service
SHALL ship built inside the package.

#### Scenario: A packed install

- **WHEN** a project installs the packed `relkit` and mounts the built-in service
- **THEN** it checks, builds and starts on Bun and on Node with no other RelKit package than its stores need
