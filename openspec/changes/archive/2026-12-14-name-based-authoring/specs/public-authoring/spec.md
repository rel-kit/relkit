# Spec Delta

## ADDED Requirements

### Requirement: A descriptor has one name

Every descriptor in a service SHALL have one name, `<service>.<word>`. The service is its service
folder. The word is its `id` when it declares one, and otherwise its file name without the kind suffix,
in camelCase. The name SHALL be what application code writes to refer to the descriptor and the path at
which a context, the runtime handle and the browser client reach it. A descriptor that keeps an earlier
dotted ID SHALL be named by that ID with each segment in camelCase.

#### Scenario: The file names it

- **WHEN** `functions/create-order.function.ts` in the service `orders` has no `id`
- **THEN** its name is `orders.createOrder`

#### Scenario: The `id` names it

- **WHEN** a cache in the service `orders` declares `id: "rateLimits"`
- **THEN** its name is `orders.rateLimits`

#### Scenario: An earlier dotted ID

- **WHEN** a cache keeps `id: "orders.rate-limits"`
- **THEN** its stored ID is unchanged and its name is `orders.rateLimits`

### Requirement: An `id` is one word

`id` SHALL be optional on every descriptor kind and SHALL be one camelCase word, without `-`, `_` or
`.`. In a service written in the name form, RelKit SHALL store `<service>.<word>`, so the stored ID is
the name. A dotted or hyphenated `id` SHALL keep working as written and SHALL be reported as
`RELKIT_ID_FORMAT`, which SHALL say whether the word gives the same stored ID.

#### Scenario: A word

- **WHEN** a cache in the name-form service `orders` declares `id: "rateLimits"`
- **THEN** its stored ID is `orders.rateLimits`

#### Scenario: No `id`

- **WHEN** `cache/prices.cache.ts` in that service exports `prices` with no `id`
- **THEN** it compiles, and its name and stored ID are `orders.prices`

#### Scenario: A dotted ID the word keeps

- **WHEN** a channel declares `id: "orders.updates"`
- **THEN** `relkit check` warns with `RELKIT_ID_FORMAT` and says to write `id: "updates"` or to drop it

#### Scenario: A dotted ID the word would change

- **WHEN** a cache declares `id: "orders.rate-limits"`
- **THEN** the warning says that `id: "rateLimits"` stores `orders.rateLimits`, that the cache's entries
  are keyed by the old ID, and names `relkit migrate --accept-identity-change`

### Requirement: The earlier service form keeps its IDs

A service SHALL be in the name form when `service.ts` exports it by name and it declares no member map.
In any other service every ID SHALL be derived and read exactly as before this change: from the member
key, the binding or the file stem, in the earlier spelling, with an `id` taken as written.

#### Scenario: An application that was not edited

- **WHEN** a service declares `functions: { createOrder }` and `create-order.function.ts` has no `id`
- **THEN** the function's stored ID is `orders.create-order`, as before

#### Scenario: A one-word ID in an earlier service

- **WHEN** a descriptor of that service declares `id: "review"`
- **THEN** its stored ID is `review`, as before

### Requirement: Descriptors are named exports

A descriptor file SHALL export its one descriptor as a named export whose name is the descriptor's word.
`relkit.config.ts` SHALL keep its default export. A default-exported descriptor SHALL keep working and
SHALL be reported as `RELKIT_EXPORT_DEFAULT`. A named export whose name is not the word SHALL keep
working and SHALL be reported as `RELKIT_EXPORT_NAME`. The earlier warning for a file without a default
export SHALL no longer be reported.

#### Scenario: A function

- **WHEN** `functions/get-order.function.ts` has `export const getOrder = defineFunction({ … })`
- **THEN** it compiles without a convention warning

#### Scenario: A default export

- **WHEN** the same file has `export default getOrder`
- **THEN** it works as before and `relkit check` reports `RELKIT_EXPORT_DEFAULT`, naming
  `export const getOrder`

#### Scenario: The export has another name

- **WHEN** `get-order.function.ts` in a name-form service exports `fetchOrder` and declares no `id`
- **THEN** its name is `orders.getOrder` and `relkit check` reports `RELKIT_EXPORT_NAME`

#### Scenario: A service, a route file and the environment contract

- **WHEN** `service.ts` exports `orders`, a `route.ts` exports `routes`, and `src/platform/env.ts`
  exports `env`
- **THEN** each compiles as the default export of that file did

### Requirement: References are written as names

Wherever a descriptor refers to another descriptor, the reference SHALL be accepted as the other's name
written as a string. Its type SHALL be the union of the application's names of the kind that place
accepts, so an editor lists them and a name that does not exist, or is of another kind, is a type error.
A descriptor file SHALL NOT need to import another descriptor to refer to it.

#### Scenario: A wrong name

- **WHEN** a function lists `"orders.prcies"` under `dependencies.cache` and no cache has that name
- **THEN** type-checking reports one error on that string

#### Scenario: A name of another kind

- **WHEN** a job's `task` holds the name of a function
- **THEN** type-checking reports one error on that string

#### Scenario: No registry yet

- **WHEN** a project has not been checked and has no generated registry
- **THEN** a reference accepts any string, and `relkit check` reports an unknown name with its file and
  line

### Requirement: Name conventions are warnings

`relkit check` SHALL warn with `RELKIT_CONVENTION_NAME`, without failing, when a descriptor's word ends
with the word for its own kind, and when a job's `name` differs from its word. The warning SHALL show
the name it suggests. The camelCase ID-style warning SHALL NOT be reported for an `id` that is one word.

#### Scenario: A name ends with its kind

- **WHEN** an event file is `events/order-created-event.event.ts`
- **THEN** `relkit check` warns, suggests `orders.orderCreated`, and exits zero if nothing else is wrong

#### Scenario: A job's name differs

- **WHEN** `jobs/nightly-export.job.ts` declares `name: "exportNightly"`
- **THEN** the job keeps that name in the browser client and `relkit check` warns that it differs from
  `nightlyExport`

### Requirement: Declared errors are listed and raised by name

A function, task or event function SHALL list its declared errors by name, and its handler context SHALL
then offer `fail(name, data)`, which accepts only the listed names, checks `data` against that error's
schema at compile time, raises the declared error and never returns. The error's public code SHALL
remain its stored ID. Constructing an error descriptor and the `fail` helper SHALL keep working and SHALL
be reported as deprecated.

#### Scenario: A declared error is raised

- **WHEN** a handler that lists `"orders.notFound"` returns `context.fail("orders.notFound", { orderId })`
- **THEN** the caller receives the declared error with the code of its stored ID

#### Scenario: An undeclared error

- **WHEN** a handler calls `context.fail` with a name its function does not list
- **THEN** type-checking reports one error on that name

#### Scenario: The return is forgotten

- **WHEN** a handler calls `context.fail(...)` without `return`
- **THEN** the error is still raised at run time, and the code after the call is typed as unreachable

#### Scenario: An instance is returned

- **WHEN** a handler has `return new orderNotFound(input)` with an imported error
- **THEN** it works as before and `relkit check` reports a deprecation that names `context.fail`

### Requirement: Middleware can declare dependencies

`defineMiddleware(path, options)` SHALL accept `dependencies` as lists of names. The handler's third
argument SHALL then carry a typed client for each declared dependency, nested by service, beside what it
carries today. The path argument, the HTTP context, the continuation, `provides` and the order of
middleware SHALL be unchanged, and the handler-only form SHALL stay valid.

#### Scenario: Middleware calls a function

- **WHEN** middleware declares `functions: ["orders.authorizeOrder"]` and awaits
  `relkit.functions.orders.authorizeOrder(input)`
- **THEN** the call is typed by that function and runs with the identity `system`

#### Scenario: An undeclared client

- **WHEN** that middleware reads `relkit.cache`
- **THEN** type-checking reports an error

#### Scenario: Middleware without options

- **WHEN** middleware is declared as `defineMiddleware(path, handler)` and calls `getRelkit()`
- **THEN** it compiles and behaves as before, with no warning unless `check.handleOutsideStartup` is set

### Requirement: A route file exports one route map

A route file SHALL be able to export `routes`, a `defineRoutes(map)` call whose keys are HTTP methods or
`ALL`. A value SHALL be a function's name, an object with `target` and the options of a function route,
or an object with `handler` and the options of a raw route; never `target` and `handler` together. `ALL`
SHALL accept a handler only. A raw route's `id` SHALL be optional and derived as a function route's is.

#### Scenario: Three methods in one map

- **WHEN** a route file exports a map with `GET: "orders.getOrder"`, `DELETE: { target:
  "orders.deleteOrder", successStatus: 202 }` and `POST: { handler }`
- **THEN** the three compile to the same route contracts as the same routes declared one by one

#### Scenario: A private function as target

- **WHEN** a route names a function that its service does not list
- **THEN** type-checking reports an error on the name

#### Scenario: A raw route declares dependencies

- **WHEN** a `handler` entry declares `dependencies: { jobs: ["orders.exportOrders"] }`
- **THEN** its handler's second argument carries `jobs.orders.exportOrders`, typed

#### Scenario: A raw route declares none

- **WHEN** a `handler` entry has no `dependencies`
- **THEN** its handler is typed with the request alone

#### Scenario: Every method to one handler

- **WHEN** a route file exports `defineRoutes({ ALL: { handler: auth.handler } })`
- **THEN** every method of that path reaches the handler, as `export const ALL` did

#### Scenario: Target and handler together

- **WHEN** one method's entry has both `target` and `handler`
- **THEN** type-checking reports one error on that entry

### Requirement: The configuration's variable builder is `envVar`

`relkit/config` SHALL export `envVar`, the builder that names an environment variable in the application
configuration, with the behaviour of the `env` export it replaces.

#### Scenario: Both builders are used

- **WHEN** a configuration uses `envVar.string("DATABASE_URL")` for one entry and the deprecated
  `env.string("REDIS_URL")` for another
- **THEN** both entries resolve as before and `relkit check` reports one deprecation warning that names
  `envVar`

## MODIFIED Requirements

### Requirement: File-system route authoring

Application HTTP routes SHALL be exported from `src/routes/**/route.ts`, either as the named export
`routes` holding a route map or as named HTTP methods, SHALL derive their path and method from source
structure, SHALL retain explicit stable route IDs, and SHALL allow multiple methods in one file.

#### Scenario: Multi-method route file is authored

- **WHEN** one `route.ts` exports `GET` and `PATCH` route descriptors
- **THEN** both descriptors use the file-derived path, preserve their explicit IDs, and compile as distinct method/path operations

#### Scenario: Dynamic and catch-all segments are authored

- **WHEN** route files contain `[id]`, `[...parts]`, or `[[...parts]]` directory segments
- **THEN** their target inputs receive a string, non-empty string array, or optional string array respectively

#### Scenario: Legacy route file is authored

- **WHEN** a project exports a route from `*.route.ts`, has a default export, or supplies `method` or `path`
- **THEN** compilation fails with a source-located migration diagnostic and a minimal corrected example

#### Scenario: A route map is exported

- **WHEN** one `route.ts` has `export const routes = defineRoutes({ GET: …, PATCH: … })`
- **THEN** both methods use the file-derived path and compile as distinct method/path operations

#### Scenario: A map and named methods in one file

- **WHEN** a `route.ts` exports `routes` and also exports a named method
- **THEN** compilation fails with a diagnostic that names both and asks for one form

### Requirement: Convention-first route contracts

A function route SHALL infer routine request and response mappings from its target function schema while retaining complete explicit mapping overrides for transport-specific behavior, and SHALL accept `http.override`, which maps only the input fields it lists and leaves every other field inferred.

#### Scenario: Read route input is inferred

- **WHEN** a read-method route targets a function with an object input containing path-segment keys and other fields
- **THEN** matching segment keys come from the path and remaining fields come from the query

#### Scenario: Write route input is inferred

- **WHEN** a write-method route targets a function with an object input containing path-segment keys and other fields
- **THEN** matching segment keys come from the path and remaining fields come from a JSON body

#### Scenario: Inference is ambiguous

- **WHEN** the target input lacks a projectable object schema or a path segment has no matching input field
- **THEN** compilation fails and explains how to provide an explicit request mapping

#### Scenario: Routine response is inferred

- **WHEN** a target returns a non-void output or throws a declared HTTP error
- **THEN** the route exposes the output as `200`, declared errors at their mapped statuses, and validation failures as `422`

#### Scenario: Non-routine transport is declared

- **WHEN** a route supplies `request: http.input(...)` or explicit `responses`
- **THEN** that declaration completely replaces inference for the corresponding contract

#### Scenario: Two fields come from headers

- **WHEN** a write route supplies `request: http.override({ orderId: http.header("idempotency-key") })`
- **THEN** `orderId` comes from that header and every other input field comes from where inference puts it

#### Scenario: An override names no input field

- **WHEN** `http.override` has a key that is not a field of the target's input
- **THEN** type-checking reports one error on that key

### Requirement: Dependencies are declared once

A function SHALL declare everything it calls under `dependencies` (functions, databases, cache,
buckets, events, channels, tasks, jobs, agents, emails and PDFs) as a list of names per kind, and SHALL
reach each through `ctx.<kind>.<service>.<name>`. A service's name in a list SHALL stand for every
member of that kind the declaring descriptor may see. The graph SHALL take its edges from these
declarations.

#### Scenario: Undeclared dependency

- **WHEN** a handler uses `ctx.cache.orders.prices` without listing `"orders.prices"` or `"orders"`
  under `dependencies.cache`
- **THEN** type-checking fails

#### Scenario: Event publication

- **WHEN** a function lists `"orders.orderCreated"` under `dependencies.events`
- **THEN** it publishes through `ctx.events.orders.orderCreated.publish(payload)` and the graph shows
  the publication edge

#### Scenario: An email and a PDF

- **WHEN** a function declares `dependencies: { emails: ["orders.receipt"], pdfs: ["orders.invoice"] }`
- **THEN** it sends through `ctx.emails.orders.receipt.send(options)`, renders through
  `ctx.pdfs.orders.invoice.render(input)`, and the graph shows an edge from the function to each

#### Scenario: A whole service

- **WHEN** a function declares `functions: ["orders", "billing.charge"]`
- **THEN** `ctx.functions.orders` offers every function of `orders` the declaring function may see,
  `ctx.functions.billing` offers `charge` only, and `ctx.functions.shipping` is a type error

#### Scenario: The database is declared

- **WHEN** a function in the name-list form declares `databases: ["database"]`
- **THEN** it reads and writes through `ctx.database`, and a function in that form that does not declare
  it has no `ctx.database`

#### Scenario: The earlier map form

- **WHEN** a function declares `dependencies: { cache: { prices } }` with an imported descriptor
- **THEN** it compiles and runs as before, reaches the cache at `ctx.cache.prices`, and `relkit check`
  reports a deprecation warning that names the list form

#### Scenario: A descriptor of the wrong kind in the earlier map form

- **WHEN** a function declares `dependencies: { functions: { cleanup } }` where `cleanup` is a task
- **THEN** type-checking reports one error, on the `functions` key

### Requirement: One spelling per concept

Each concept SHALL have one public API that documentation, templates and scaffolds use: one `defineJob`,
one `defineAgent`, one `jobs` key on `defineApp`, and no alias pairs such as `getJsonSchema` and
`toJsonSchema`, the builder's `void` and `undefined`, or `defineTransform` and `defineRequestTransform`.
A form that a release deprecates MAY remain beside its replacement for the deprecation window, with its
coded warning.

#### Scenario: Removed alias is used

- **WHEN** an application uses a removed alias or duplicate API
- **THEN** type-checking fails and `relkit migrate` rewrites it to the remaining API

#### Scenario: A deprecated form is used

- **WHEN** an application uses a form that is deprecated and not yet removed
- **THEN** it works, `relkit check` reports its deprecation warning, and no documentation page, template
  or scaffold shows it
