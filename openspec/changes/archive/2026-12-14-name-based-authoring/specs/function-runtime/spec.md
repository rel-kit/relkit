# Spec Delta

## ADDED Requirements

### Requirement: The handler context follows the dependency form

A handler whose function declares dependencies as name lists SHALL receive each client at
`context.<kind>.<service>.<name>`, the default database service at `context.database` and any other
database service at `context.databases.<name>`, and SHALL receive nothing it did not declare. A handler
whose function uses the earlier map form SHALL receive the context it received before.

#### Scenario: Two caches of one service

- **WHEN** a function declares `cache: ["orders"]` and the service has `orders.prices` and
  `orders.rateLimits`
- **THEN** the handler reads `context.cache.orders.prices` and `context.cache.orders.rateLimits`

#### Scenario: Calls keep their identity

- **WHEN** a handler awaits `context.functions.billing.charge(input)`
- **THEN** the call enters the common invocation boundary with the caller's identity and trace, as a
  call through the earlier form does

#### Scenario: Never declared

- **WHEN** a handler in the list form reads `context.auth`, `context.env`, `context.log`,
  `context.trace`, `context.time`, `context.signal` or `context.invocation`
- **THEN** each is present without a declaration

### Requirement: Standalone invocation takes clients by name

`invokeFunction` SHALL accept the clients of a function in the list form at the path its handler reads
them, by kind, service and name, and SHALL keep accepting the clients of a function in the earlier map
form by their local keys.

#### Scenario: A cache of a list-form function

- **WHEN** a test calls `invokeFunction(getPrice, input, { clients: { cache: { orders: { prices: fake } } } })`
  for a function that declares `cache: ["orders.prices"]`
- **THEN** the handler reads that fake at `context.cache.orders.prices`

#### Scenario: A map-form function

- **WHEN** a test passes `clients: { cache: { prices: fake } }` for a function that declares
  `dependencies: { cache: { prices } }`
- **THEN** it works as before

#### Scenario: A declared client is missing

- **WHEN** a list-form function reads a declared client the test did not pass
- **THEN** invocation fails with the dependency-configuration error, naming `orders.prices`

### Requirement: `fail` raises a declared error

`context.fail(name, data)` SHALL raise the declared error with that name by throwing, so the runtime
handles it as it handles a thrown instance of that error: the same public code, data validation, HTTP
mapping, retry classification and telemetry.

#### Scenario: Through a route

- **WHEN** a function called by a route fails with an error whose HTTP mapping is 404
- **THEN** the response is 404 with the error's public code and safe data

#### Scenario: Data does not match at run time

- **WHEN** `fail` is called with data that does not satisfy the error's schema
- **THEN** the failure is reported as an invalid declared error, as for a thrown instance today, and the
  invalid data is not exposed
