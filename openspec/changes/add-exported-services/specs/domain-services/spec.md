# Spec Delta

## ADDED Requirements

### Requirement: An imported service is one service boundary

A folder whose `service.ts` exports the result of `importService` SHALL be a service like any other:
its public members SHALL be those the export makes public, other services SHALL depend on it by name
under the existing rules, and its `service.ts` SHALL be the only file another service or a route may
import from it. A descriptor the application adds in that folder SHALL be a member of the same service.

#### Scenario: A whole-service dependency

- **WHEN** a `billing` function declares `functions: ["payments"]` and `payments` is an import
- **THEN** `context.functions.payments` offers the functions the export makes public

#### Scenario: A typed route to an imported function

- **WHEN** a route file has `defineServiceRoutes(payments, { POST: "createPayment" })`
- **THEN** the route compiles with the input and output of the package's function

#### Scenario: An event function listens to an import

- **WHEN** an application event function declares `event: "payments.paid"`
- **THEN** it receives the payload type of the package's event
