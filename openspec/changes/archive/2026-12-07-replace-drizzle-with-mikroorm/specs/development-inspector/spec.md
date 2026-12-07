# development-inspector Delta

## ADDED Requirements

### Requirement: Inspector shows entities, statements and migrations

The Inspector map SHALL show database, entity and view nodes with their edges. A request's trace SHALL have a
Database tab that lists its statements in order. A Database page SHALL rank slow statements and show the
pending migrations of each database service. None of them SHALL show a client, a credential, a connection
value or a parameter value outside `development-redacted` mode.

#### Scenario: A trace with database calls

- **WHEN** a developer opens the trace of a request that ran three statements
- **THEN** the Database tab lists the three statements in order, with duration and target

#### Scenario: A pending migration

- **WHEN** a database service has a pending migration
- **THEN** the Database page shows the service, the migration name and the command to apply it

#### Scenario: Data ownership

- **WHEN** a developer opens the map of an application with two database services
- **THEN** each entity is shown under its database, and each function is linked to the databases it declares
