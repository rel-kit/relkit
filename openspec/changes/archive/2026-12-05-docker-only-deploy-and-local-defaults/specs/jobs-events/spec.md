# jobs-events Delta

## ADDED Requirements

### Requirement: Event delivery modes and stores

An event function with `delivery: "ephemeral"` SHALL run in process with no store and no event provider.
A durable event function SHALL need a Postgres `database`, and SHALL never be run as ephemeral in its place.

#### Scenario: Ephemeral event without a database

- **WHEN** an application with no `database` publishes an event whose function is ephemeral
- **THEN** the function runs

#### Scenario: Durable event without a database

- **WHEN** an application with a durable event function and no Postgres `database` is checked
- **THEN** the check fails and names the function, the `database` key and `delivery: "ephemeral"`

### Requirement: An event function without a connection uses the default entry

An event function that names no `connection` SHALL use the same entry as an event without one: the Postgres
`database` entry `default`, or the only one. A named entry SHALL be kept and checked against the application's
entries.

#### Scenario: Only one named entry

- **WHEN** an application has one Postgres `database` entry keyed `main` and an event function without `connection`
- **THEN** the application compiles without a diagnostic and the function's trigger is bound to `main`

#### Scenario: A default beside another entry

- **WHEN** an application has Postgres `database` entries `default` and `audit`, and an event function has no `connection`
- **THEN** the function's trigger is bound to `default`

## REMOVED Requirements

### Requirement: An event function without a profile uses the application's default

**Reason**: Replaced by "An event function without a connection uses the default entry".

**Migration**: Rewrite by hand; the changelog shows the new form.
