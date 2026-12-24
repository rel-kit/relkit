## ADDED Requirements

### Requirement: An exported service holds no notification

`relkit check` in a package SHALL fail with `RELKIT_SERVICE_EXPORT_NOTIFICATION` when an exported service
defines or sends a notification, or is itself a notifications service, and SHALL name an event or a hook as the
way to let the importer notify.

#### Scenario: A package with a notification

- **WHEN** an exported service has `notifications/paid.notification.ts`
- **THEN** the check fails with that code at that file
