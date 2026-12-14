# Spec Delta

## ADDED Requirements

### Requirement: Middleware and raw routes receive the clients they declare

The HTTP runtime SHALL give middleware and a raw route handler a typed client for each dependency they
declare, bound to the running application, and SHALL run calls made through those clients with the
identity `system`, as `getRelkit()` does. It SHALL give them no client they did not declare, and a raw
route that declares none SHALL be called with the request alone.

#### Scenario: A raw route triggers a job

- **WHEN** a raw route that declares `jobs: ["orders.exportOrders"]` awaits
  `relkit.jobs.orders.exportOrders.trigger(input)`
- **THEN** the job is accepted through the same submission path as a trigger from a function

#### Scenario: Two applications in one process

- **WHEN** two applications run in one process and each has middleware with declared dependencies
- **THEN** each middleware's clients reach its own application only

### Requirement: A rate limit names its store

A route's rate limit SHALL accept its store as the name of a cache whose value is a number. The earlier
reference object SHALL keep working with a deprecation warning.

#### Scenario: A named store

- **WHEN** a route declares `rateLimit: { limit, windowMs, key, store: "orders.rateLimits" }`
- **THEN** the limit is counted in that cache, as with the reference object for the same cache

#### Scenario: A cache of another value type

- **WHEN** `store` names a cache whose value is not a number
- **THEN** type-checking reports one error on the name
