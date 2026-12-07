# function-runtime Delta

## MODIFIED Requirements

### Requirement: Specialized services share the managed generation lifecycle

Runtime startup SHALL resolve environment values, activate each database service once, activate the sole Better Auth service after its database and route metadata are available, and SHALL not report readiness until providers and specialized services are ready.

#### Scenario: Database startup fails

- **WHEN** a database service cannot open its connection
- **THEN** the generation remains not ready, application traffic is not admitted, and nothing is closed for the failed activation

#### Scenario: Generation shuts down

- **WHEN** an activated generation drains and stops
- **THEN** each database connection is closed at most once and failure does not prevent remaining cleanup attempts

### Requirement: Generated application context reflects active services

Function context SHALL expose the resolved application environment type, each database service's typed
repositories and transactions under `databases.<service>` with the default service also under `database`,
and the session type inferred from the application's Better Auth instance through `auth.getSession`,
without a service-context patch field. The repositories of one invocation SHALL be bound to that invocation's
session.

#### Scenario: Function uses application capabilities

- **WHEN** a compiled function reads an environment key, an entity's extension method, and authentication
  session
- **THEN** all three are statically typed and resolve from the active generation at runtime

#### Scenario: Two databases

- **WHEN** an application defines `main` and `analytics` database services and a function declares
  both
- **THEN** `ctx.databases.analytics` is typed with the analytics entities and `ctx.database` refers to
  the default service

#### Scenario: Two invocations at once

- **WHEN** two invocations of one function run at the same time
- **THEN** each has its own session, and a rollback of one does not undo the other's writes
