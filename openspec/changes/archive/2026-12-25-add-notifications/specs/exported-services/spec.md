## ADDED Requirements

### Requirement: An exported service holds no notification

`relkit check` in a package SHALL fail with `RELKIT_SERVICE_EXPORT_NOTIFICATION` when an exported service
defines or sends a notification, or is itself a notifications service, and SHALL name an event or a hook as the
way to let the importer notify.

#### Scenario: A package with a notification

- **WHEN** an exported service has `notifications/paid.notification.ts`
- **THEN** the check fails with that code at that file

### Requirement: An imported member keeps its types

The generated registry SHALL type each member of a mounted service from its export: a function's input and
output, and every other kind as its descriptor. A package built before this change SHALL still type-check.

#### Scenario: A wrong input

- **WHEN** a function calls `context.functions.payments.createPayment` of an import with a field it does not have
- **THEN** type-checking reports an error on that field
