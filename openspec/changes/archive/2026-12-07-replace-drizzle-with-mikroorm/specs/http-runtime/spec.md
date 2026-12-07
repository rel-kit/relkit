# http-runtime Delta

## MODIFIED Requirements

### Requirement: Application traffic follows complete readiness

Liveness SHALL remain available during startup. Readiness and non-internal application traffic SHALL remain unavailable until environment, selected dependency requirements, required providers and registrations, and selected database/Better Auth capabilities complete activation, and while a database service has a pending migration. Optional inspection and history failures SHALL NOT block an otherwise healthy application.

#### Scenario: Request arrives during auth startup
- **WHEN** an application request arrives before Better Auth activation completes
- **THEN** the runtime returns a not-ready response rather than invoking a raw or function route

#### Scenario: A migration is pending
- **WHEN** a request arrives while a database service has a pending migration
- **THEN** the runtime returns a not-ready response, and readiness reports `RELKIT_DB_MIGRATION_PENDING`
