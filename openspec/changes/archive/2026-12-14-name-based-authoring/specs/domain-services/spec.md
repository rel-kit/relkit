# Spec Delta

## ADDED Requirements

### Requirement: A service can list its members by name

`defineService` SHALL accept, for functions, events, tasks and jobs, a list of the names of its own
descriptors in place of a map of imported descriptors. A listed descriptor SHALL be public and an
unlisted one SHALL be internal to the service, as with maps. A service declared with lists SHALL need no
import of a member, SHALL NOT mix a list and a map in one declaration, and SHALL be the named export of
`service.ts` under the service's name.

#### Scenario: A service without imports

- **WHEN** `service.ts` has `export const orders = defineService({ … })` with
  `functions: ["orders.createOrder", "orders.getOrder"]` and `tasks: ["orders.exportOrders"]`
- **THEN** it compiles with no import of a member file, those three are public and every other
  descriptor of `orders` is internal

#### Scenario: A name of another service

- **WHEN** the `orders` service lists `"billing.charge"`
- **THEN** compilation fails with `RELKIT_DOMAIN_BOUNDARY`

#### Scenario: Lists and maps together

- **WHEN** one `defineService` call gives `functions` as a list and `tasks` as a map
- **THEN** type-checking reports an error that asks for one form

### Requirement: A listed member is reached by its name

For a service declared with lists, every member SHALL be reached on a handler context, on the runtime
handle and in the browser client by its name, and the service SHALL have no member key of its own. For
a service declared with maps, the member key SHALL keep deciding the server path, as before.

#### Scenario: A task after the move to lists

- **WHEN** a service that had `tasks: { exportOrdersTask }` for the task `orders.export-orders` declares
  `tasks: ["orders.exportOrders"]`
- **THEN** the task is at `relkit.tasks.orders.exportOrders`, it keeps `id: "orders.export-orders"` and
  its runs, and `relkit.tasks.orders.exportOrdersTask` is a type error

#### Scenario: A function whose member key decided its ID

- **WHEN** a function with no `id` was exposed as `fetchOrder` from `get-order.function.ts`, so its
  stored ID is `orders.fetch-order`, and `relkit migrate` moves its service to lists
- **THEN** the migration writes `id: "fetchOrder"` into the function and exports it as `fetchOrder`;
  its stored ID becomes `orders.fetchOrder`, and its route IDs and client path are unchanged

### Requirement: Dependencies across services respect what a service lists

A descriptor SHALL be able to depend, by name, on any descriptor of its own service and on the public
descriptors of another service. A dependency on another service's internal descriptor SHALL fail the
check. A whole-service entry SHALL give the declaring descriptor exactly what it could list one by one:
the public members of another service, and every member of its own.

#### Scenario: A private function of another service

- **WHEN** a `billing` function lists `"orders.priceOrder"` and `orders` does not list it
- **THEN** `relkit check` fails with `RELKIT_DEPENDENCY_PRIVATE`, naming the function, the service and
  the line of `service.ts` to add it to

#### Scenario: A whole service from outside

- **WHEN** a `billing` function declares `functions: ["orders"]`
- **THEN** `ctx.functions.orders` offers the functions `orders` lists, and an internal function of
  `orders` is not on it

#### Scenario: Inside the service

- **WHEN** an `orders` function lists an internal function of `orders`
- **THEN** the check passes
