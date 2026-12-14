# Spec Delta

## ADDED Requirements

### Requirement: The generated registry covers every kind by name

The generated context registry SHALL list, by name, every descriptor of every kind that can be referred
to: functions, events, tasks, jobs, caches, buckets, channels, agents, tools, errors, constants, prompts,
databases, emails and PDFs, each mapped to its descriptor's type without importing a module at run time.
It SHALL list separately the functions that services make public. The entries SHALL be sorted, and the
ID-keyed entries that exist SHALL remain.

#### Scenario: A new function

- **WHEN** a function file is added and `relkit check` or a development reload runs
- **THEN** its name is in the registry, an editor offers it wherever a function name is accepted, and a
  second run rewrites nothing

#### Scenario: A descriptor is deleted

- **WHEN** a cache file is deleted and the project is checked
- **THEN** its name is gone from the registry and every reference to it is a type error

### Requirement: Name collisions are reported

When two descriptors of one kind have the same name, `relkit check` SHALL report
`RELKIT_NAME_COLLISION` with both sources, and neither SHALL be given a name-based path or registry
entry; both SHALL stay reachable in every way they were before. The report SHALL have the level of
`check.nameCollision`, a warning by default.

#### Scenario: Two IDs, one name

- **WHEN** an application has the caches `orders.rate-limits` and `orders.rateLimits`
- **THEN** `relkit check` warns with both files, exits zero, and both caches work as before

#### Scenario: The level is raised

- **WHEN** the same application sets `check: { nameCollision: "error" }`
- **THEN** `relkit check` fails with the same diagnostic

### Requirement: Edges come from names wherever they are declared

The graph SHALL have an edge for every dependency declared by name: from a function, task or event
function, from middleware, from a raw route and from a channel, and for a job's task, an agent's
tools, a tool's target, a rate limit's store and a route's target. An edge SHALL point at the same
node as the reference it replaces.

#### Scenario: Middleware declares a function

- **WHEN** middleware declares `functions: ["orders.authorizeOrder"]`
- **THEN** the graph has an edge from that middleware to `orders.authorizeOrder`

#### Scenario: A migrated application

- **WHEN** `relkit migrate` moves the commerce example from imports to names
- **THEN** every edge the graph had before is present afterwards, and the added edges are only those of
  middleware, raw routes, guards and declared databases

### Requirement: A whole-service entry is an edge to every member it gives

For a whole-service entry, the graph SHALL have one edge from the declaring descriptor to every member
the entry gives it: the listed members of another service, and every other member of its own. The entry
SHALL count as used when the handler uses any of them.

#### Scenario: Another service

- **WHEN** a function declares `functions: ["billing"]` and `billing` lists `chargeCard` and `refundCard`
- **THEN** the graph has an edge from the function to each of the two

#### Scenario: Its own service

- **WHEN** `orders.createOrder` declares `cache: ["orders"]`
- **THEN** the graph has an edge from it to every cache of `orders`

### Requirement: A dependency cycle fails the check

`relkit check` SHALL fail with `RELKIT_DEPENDENCY_CYCLE` when a function reaches itself through the
functions declared by name, a function that lists itself included, and SHALL show the path. Whole-service
entries SHALL count with every edge they give. Giving a handler a return type SHALL NOT make a cycle
valid.

#### Scenario: Two functions call each other

- **WHEN** `orders.ping` lists `orders.pong` and `orders.pong` lists `orders.ping`
- **THEN** `relkit check` fails once with the path `orders.ping -> orders.pong -> orders.ping`

#### Scenario: A function lists itself

- **WHEN** `orders.walk` lists `orders.walk`
- **THEN** `relkit check` fails with the same code

#### Scenario: Two services list each other whole

- **WHEN** a function of `orders` declares `functions: ["billing"]` and a listed function of `billing`
  declares `functions: ["orders"]`, and the first is listed by `orders`
- **THEN** `relkit check` fails with the cycle and says to name the functions each one calls

#### Scenario: Events are not calls

- **WHEN** a function publishes an event and an event function of that event calls the function
- **THEN** no cycle is reported

### Requirement: Dependency and handle warnings have their own codes

`relkit check` SHALL report a declared dependency that no handler path uses as
`RELKIT_DEPENDENCY_UNUSED`, a `getRelkit()` call inside a function, task or event-function handler as
`RELKIT_HANDLE_IN_HANDLER`, and a `getRelkit()` call in middleware or a raw route as
`RELKIT_HANDLE_UNDECLARED`. Each SHALL have the level of its `check` rule: `dependencyUnused`,
`handleInHandler` and `handleOutsideStartup`.

#### Scenario: A dependency is never used

- **WHEN** a function lists `"orders.prices"` and its handler never reads it
- **THEN** `relkit check` warns with `RELKIT_DEPENDENCY_UNUSED` at the list entry

#### Scenario: The handle inside a handler

- **WHEN** a function handler calls `getRelkit().functions.orders.getOrder(input)`
- **THEN** `relkit check` warns that the call runs as `system` and is not in the graph, and names
  `dependencies`

#### Scenario: The handle in middleware

- **WHEN** middleware calls `getRelkit()` and `check.handleOutsideStartup` is not set
- **THEN** nothing is reported

#### Scenario: The handle in middleware, with the rule on

- **WHEN** the application sets `check: { handleOutsideStartup: "warn" }`
- **THEN** `relkit check` warns with `RELKIT_HANDLE_UNDECLARED` and names `dependencies` on the
  middleware

### Requirement: A moved durable identity is reported

When a check finds that a task, job, event, event function, cache, bucket, channel or error whose ID was
derived is gone, and a descriptor of that kind with the same definition has a new derived ID, compared
with the last successful check on that machine, `relkit check` and `relkit dev` SHALL warn with
`RELKIT_IDENTITY_MOVED`, name both IDs and what is keyed by the old one, and say how to keep it.

#### Scenario: A cache file is renamed by hand

- **WHEN** `cache/prices.cache.ts`, which has no `id`, is renamed to `unit-prices.cache.ts` outside
  `relkit rename`
- **THEN** the next check warns that entries under `orders.prices` are no longer reached, and names
  `id: "prices"` and `relkit rename cache`

#### Scenario: A fresh clone

- **WHEN** the machine has no earlier check to compare with
- **THEN** nothing is reported

## MODIFIED Requirements

### Requirement: Source-scoped IDs are inferred except for public contracts

When an eligible source-scoped descriptor omits `id`, the compiler SHALL derive one filesystem-safe
stable ID from its kind, service-relative hierarchy, export or local binding, service membership and
route method and path as applicable; an explicit ID SHALL override inference. In a name-form service
every kind MAY omit `id` and the ID SHALL be `<service>.<word>`; elsewhere an error, event, bucket,
cache, channel or task SHALL require one. Moving a service between layouts SHALL preserve identities,
and source locations SHALL stay accurate.

#### Scenario: Route ID is inferred

- **WHEN** `src/routes/orders/[orderId]/route.ts` exports `GET` without an ID
- **THEN** the resolved route ID is the safe canonical equivalent of `route.get.orders.by-order-id`
  while its displayed operation remains `GET /orders/{orderId}`

#### Scenario: Function ID is inferred

- **WHEN** a named `getOrder` function descriptor under the `orders` source hierarchy, in a service
  declared with member maps, omits its ID
- **THEN** the compiler resolves a stable ID equivalent to `orders.get-order`, using the
  default-export file stem when no named binding exists

#### Scenario: Service member ID is inferred

- **WHEN** service `orders` contains member `getOrder` whose function has no explicit ID
- **THEN** the compiler resolves the member function ID as `orders.get-order`

#### Scenario: Error ID is omitted

- **WHEN** `const InvalidError = defineError(...)` is declared inside a function file and omits `id`
- **THEN** compilation fails with a source-located diagnostic that requires an explicit ID, because
  an error's ID is its public code

#### Scenario: A name-form service omits IDs

- **WHEN** `service.ts` has `export const orders = defineService({ functions: ["orders.createOrder"] })`,
  and `functions/create-order.function.ts` and `errors/not-found.error.ts` have no `id`
- **THEN** the compiler resolves `orders.createOrder` and `orders.notFound`, and the same holds for an
  event, a bucket, a cache, a channel and a task

#### Scenario: A one-word ID

- **WHEN** a descriptor of that service declares `id: "rateLimits"`
- **THEN** the compiler resolves the ID `orders.rateLimits`

#### Scenario: A dotted ID in a name-form service

- **WHEN** a task of that service keeps `id: "orders.export-orders"`
- **THEN** the compiler resolves that ID as written

#### Scenario: Inference is ambiguous

- **WHEN** an eligible descriptor has neither an explicit ID nor one statically identifiable binding,
  export, service member, or route operation
- **THEN** compilation fails with a source-located diagnostic requiring an explicit ID

#### Scenario: Two IDs collide

- **WHEN** explicit and inferred identities normalize to the same global ID
- **THEN** `RELKIT_DUPLICATE_ID` identifies every origin and no activatable output is emitted

#### Scenario: Complete service moves beneath grouping directory

- **WHEN** equivalent flat and grouped fixtures contain explicit IDs, named/default exports, private
  functions, local errors, tasks/jobs, tools, agents, and public service members
- **THEN** their logical IDs and references agree without a `services.` prefix, executable lookup
  uses those IDs, and diagnostics/source maps report each fixture's actual paths
