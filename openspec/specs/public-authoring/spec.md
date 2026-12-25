## Purpose

Defines the plain-TypeScript application authoring surface, portable contracts, descriptor semantics, conventions, and global provider selection visible to RelKit developers.

## Requirements

### Requirement: Plain TypeScript public boundary

Application developers SHALL author normal synchronous or asynchronous TypeScript handlers and
Standard Schema-compatible contracts without importing Effect, Hono, Next.js, Pulumi, cloud SDK or
provider-client types. The `relkit` main entry point SHALL expose no Effect types, Effect-specific
helpers SHALL live in the opt-in `relkit/effect` entry point, and handlers that return an Effect SHALL
be supported.

#### Scenario: Public declaration inspection

- **WHEN** the `relkit` root declarations and generated application declarations are emitted and
  scanned
- **THEN** no Effect, Hono, Next.js, Pulumi or cloud SDK type appears in an application-facing
  signature

#### Scenario: Effect helpers are opt-in

- **WHEN** an application needs `failEffect`
- **THEN** it imports it from `relkit/effect`, and the root entry point does not export it

#### Scenario: Handler returns an Effect

- **WHEN** a handler returns an Effect that succeeds or fails with a declared error
- **THEN** its result or error is handled exactly as for a Promise handler

### Requirement: Distinct function and task authoring

Functions SHALL own immediate business handlers and tasks SHALL own background handlers. Jobs SHALL target only tasks and schedules SHALL submit jobs. Routes and tools SHALL continue targeting callable functions, event functions SHALL remain event-only functions, and agents SHALL retain their existing generated/native execution. Path-scoped route middleware SHALL retain HTTP handlers. Services SHALL group original members without owning a business handler or invocation policy.

#### Scenario: Non-function handler is declared

- **WHEN** application code attempts to put a business handler on a route, job, event-trigger, tool, or service descriptor
- **THEN** the public type contract or descriptor validation rejects it

#### Scenario: Route middleware is declared

- **WHEN** application code calls `defineMiddleware(path, handler)`
- **THEN** it receives a stable middleware descriptor whose handler receives an HTTP context, continuation, and base RELKIT execution context without targeting a function

#### Scenario: Function invokes another function

- **WHEN** a handler calls `target.invoke(input)`
- **THEN** no parallel function dependency declaration or `context.functions` client is required

#### Scenario: Managed dependency is declared

- **WHEN** a function declares a task, job, bucket, cache, or agent dependency, or declares exact publishes event IDs
- **THEN** its handler and lifecycle hooks expose only the correspondingly named and typed Promise-based clients

### Requirement: TJ-044 Dot-access job names

Authored jobs MUST declare a literal camelCase `name` with the validation and uniqueness rules specified below. Generated clients, hook selectors, context aliases and Inspector usage MUST use identifier-safe names. No generator may silently normalize IDs into names or produce bracket-only job keys. Names SHALL be 1–64 ASCII characters matching `^[a-z][A-Za-z0-9]*$`, with no trimming/sanitization. The reserved set is `then`, `constructor`, `prototype`, `toJSON`, `toString`, `valueOf`, `hasOwnProperty`, `isPrototypeOf`, `propertyIsEnumerable`, `toLocaleString`, and `__proto__`. Uniqueness SHALL cover all private/exposed/implicit/explicit jobs across the application; context aliases use the same grammar.

#### Scenario: Dot-access job names

- **WHEN** a job uses name "exportOrders" and id "orders.export"
- **THEN** client.jobs.exportOrders.trigger and runs.watch typecheck, while invalid/reserved/colliding names fail without normalization

### Requirement: TJ-045 Naming does not reset durable identity

Relkit MUST keep API names separate from resolved durable IDs in manifests, generated metadata and execution routing. Renaming a public name MUST change the client contract; preserving a pinned durable ID MUST preserve historical run/schedule/dedup routing. A rename that also changes a default-derived ID MUST require an explicit identity migration.

#### Scenario: Naming does not reset durable identity

- **WHEN** the public name changes to exportAccountOrders while id "orders.export" remains pinned
- **THEN** the public fingerprint changes but durable schedule, deduplication and historical run routing remain unchanged

### Requirement: Task exports support deterministic private bindings

Task discovery SHALL preserve canonical source exports, recognize named bindings/default aliases of the same descriptor, deduplicate re-exports, and require explicit named jobs when an implicit source name cannot be resolved unambiguously. Recommended domain task/job paths SHALL not exclude otherwise valid descriptors.

#### Scenario: Named task export

- **WHEN** a named task is exported from its domain task file
- **THEN** no default-export-only warning is emitted and its unique valid source name supplies the private implicit binding

### Requirement: Standard Schema validation and projection

RelKit SHALL accept any Standard Schema-compatible schema, including Zod 4, ArkType, Effect Schema and
Valibot, for function, event, task and error contracts. JSON Schema projection SHALL use the schema's
`~standard.jsonSchema` when present and the library's own converter otherwise. The built-in
zero-dependency builder SHALL be exported as `s` from `relkit/schema`.

#### Scenario: Supported schema validates

- **WHEN** a sync or async compatible schema receives an unknown value
- **THEN** validation returns a typed value or structured issues with stable paths

#### Scenario: Zod schemas compile

- **WHEN** a function's input and output are Zod 4 schemas
- **THEN** `relkit check` succeeds and OpenAPI contains their JSON Schema

#### Scenario: Library without a JSON Schema hook

- **WHEN** a Valibot or Effect Schema contract does not expose `~standard.jsonSchema`
- **THEN** the library's own converter supplies the projection

#### Scenario: JSON Schema is unavailable

- **WHEN** a third-party Standard Schema cannot supply or support the JSON Schema needed for
  graph/OpenAPI generation
- **THEN** compilation fails with `RELKIT_SCHEMA_UNAVAILABLE` and a useful source location

### Requirement: Value-free environment contracts

Environment declarations SHALL produce static resolved types, runtime parsing rules, defaults, optional environment-specific requirements, descriptions, examples, sensitivity metadata, and JSON-safe graph projections without resolving process or file values during descriptor evaluation. Applications SHALL declare one schema whose keys receive pipeline-specific values, and SHALL NOT declare the framework-reserved `RELKIT_ENV` key.

#### Scenario: Secret environment variable is compiled

- **WHEN** an environment descriptor includes a secret variable
- **THEN** graph metadata records its name, type, requirement/default presence, and sensitivity but never its value

#### Scenario: Runtime environment is invalid

- **WHEN** a runtime generation resolves a missing or malformed required value
- **THEN** readiness fails before provider construction or traffic activation and identifies the variable without revealing secret content

#### Scenario: Identical keys receive pipeline-specific values

- **WHEN** local and production pipelines launch the same application topology with different endpoint and credential values
- **THEN** both value sets are validated against the same environment schema without provider branches

#### Scenario: Application declares the reserved runtime key

- **WHEN** an application environment schema declares `RELKIT_ENV`
- **THEN** authoring or compilation rejects it as framework-reserved

### Requirement: Stable immutable descriptors

Every compiled descriptor SHALL retain a stable ID, kind, global descriptor brand, typed reference, serializable metadata and immutability. Task ID and semantic version SHALL be explicit. An explicit job SHALL require a literal name and resolve omitted durable id to that name; an implicit job SHALL retain its task ID. Application/event/bucket/cache IDs SHALL remain explicit; existing function/route/service/tool/agent/error/middleware/transform inference SHALL remain supported. Task and job namespaces SHALL permit one task and one job with equal durable IDs while graph identities remain distinct; all collisions within required uniqueness scopes SHALL fail.

#### Scenario: Descriptor is mutated in development

- **WHEN** application code attempts to mutate a descriptor after creation
- **THEN** the mutation fails rather than silently changing compilation behavior

#### Scenario: Explicitly identified descriptor source moves

- **WHEN** a descriptor with an explicit ID moves to another source path without changing its ID or contract
- **THEN** its logical graph and deployment identity remain unchanged apart from source-location metadata

#### Scenario: Inferred descriptor source moves

- **WHEN** a descriptor with an inferred ID moves to a different identity-bearing hierarchy
- **THEN** compilation deterministically derives the new ID and compatibility output reports the logical identity change

#### Scenario: Inferred identities collide

- **WHEN** two distinct descriptors derive the same stable ID within a required uniqueness scope
- **THEN** compilation fails with a collision diagnostic identifying both source bindings and suggests an explicit override

### Requirement: Transport-independent function lifecycle

Function handlers and their optional `onBefore` and `onAfter` hooks SHALL receive typed values and execution context without an HTTP request argument.

#### Scenario: Function is invoked from different transports

- **WHEN** the same function is invoked directly, over HTTP, by a job, event, tool, or agent
- **THEN** its handler and hooks have identical signatures and receive transport data only when explicitly mapped into function input

#### Scenario: Function hooks transform values

- **WHEN** `onBefore` returns input or `onAfter` returns successful output
- **THEN** the returned value becomes the validated value for the next lifecycle stage

### Requirement: Serializable route and selector DSLs

HTTP request/response mappings SHALL be declarative and serializable, SHALL preserve type relationships to their target functions, and SHALL reject arbitrary executable mapping closures; business event functions SHALL name one exact generated-registry event rather than expose a selector DSL.

#### Scenario: Route mapping is projected

- **WHEN** a route maps path, query, header, cookie, JSON body, multipart, constant, nested, optional, default, or named-transform values
- **THEN** the mapping can be serialized into the graph and checked against the target input

#### Scenario: Named transform is declared

- **WHEN** a route binds a stable transform ID to a Standard Schema-compatible validator/transform
- **THEN** the graph contains only the ID and deterministic schema projection while the executable validator is resolved through the hash-matched runtime manifest

#### Scenario: Event selector combines known events

- **WHEN** `defineEventFunction` names a known event ID
- **THEN** its input is inferred from that exact event and no wildcard or multi-event selector is authored

### Requirement: Conventions warn without excluding descriptors

Recommended directories, suffixes, grouping, and ID style SHALL continue to produce non-fatal diagnostics for branded descriptors, except that HTTP routes SHALL use the required `src/routes/**/route.ts` named-method convention because the source path defines their public URL and method.

#### Scenario: Valid non-route descriptor uses the wrong path

- **WHEN** a branded bucket descriptor is exported outside `src/buckets/**/*.bucket.ts`
- **THEN** compilation includes it and emits a convention warning without a non-zero exit solely for that warning

#### Scenario: Route uses the wrong path

- **WHEN** a route descriptor is exported outside `src/routes/**/route.ts`
- **THEN** compilation rejects it with a migration diagnostic because its method/path cannot be derived from the required convention

### Requirement: Declared public errors

Applications SHALL declare typed errors with an explicit ID, validated safe data, a message, optional
HTTP mapping and optional retry metadata. Handlers SHALL throw or return instances of declared
errors, and both SHALL type-check. Omitted retry metadata SHALL mean non-retryable, and a declared
error that a handler never raises SHALL NOT be a type error.

#### Scenario: Declared error is thrown

- **WHEN** a handler throws an error instance created from a declared error descriptor
- **THEN** the runtime can distinguish and safely expose the declared failure from provider failures,
  cancellation, timeouts, and unexpected defects

#### Scenario: Declared error is returned

- **WHEN** a handler returns an instance of a declared error
- **THEN** the runtime treats it the same as throwing it

#### Scenario: Error identity is omitted

- **WHEN** a `defineError` declaration omits `id`
- **THEN** compilation fails with a source-located diagnostic requiring an explicit ID, because the
  ID is the error's public code

#### Scenario: Retry metadata is omitted

- **WHEN** a declared error does not specify `retry`
- **THEN** its normalized retry classification is `never`

#### Scenario: Retry delay is declared

- **WHEN** retry metadata is `later` or contains `{ kind: "later", afterMs }`
- **THEN** the descriptor records a retryable classification and validates any `afterMs` as a finite
  non-negative millisecond delay

#### Scenario: Declared error is never raised

- **WHEN** a function declares an error that its handler never raises
- **THEN** type-checking succeeds, and an optional lint rule can report the unused declaration

### Requirement: Ordinary application libraries remain opaque

Application developers SHALL remain free to call ordinary libraries from function handlers, and RelKit SHALL NOT infer or add those libraries' persistence, identity, workflow, knowledge, or other internal concepts to the application graph.

#### Scenario: Function uses an ordinary library

- **WHEN** a function imports and calls a non-RelKit database or HTTP client library
- **THEN** RelKit models only authored RelKit descriptors, explicitly declared managed resources, and observed RelKit descriptor calls, not the library's internal resources or behavior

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

### Requirement: Bounded file inputs

The default schema builder SHALL validate Web `File` values with optional byte and media-type limits, and route mappings SHALL support single and repeated multipart fields without exposing an HTTP-framework type.

#### Scenario: Valid file is submitted

- **WHEN** a multipart field contains a file within its declared byte and media-type limits
- **THEN** the target receives the validated Web `File`

#### Scenario: Invalid file is submitted

- **WHEN** a multipart file is missing, too large, or has a disallowed media type
- **THEN** request validation fails safely before target invocation

### Requirement: Serializable route rate limits

Routes SHALL support a serializable rate-limit policy containing a positive limit, window, request-derived key, and optional logical cache store without exposing runtime-framework types or arbitrary executable key functions.

#### Scenario: Production route uses rate limiting

- **WHEN** a production route declares a rate limit
- **THEN** it references a shared cache store or production validation rejects the configuration

#### Scenario: Development route omits a store

- **WHEN** a development route declares a rate limit without a store
- **THEN** a generation-local in-memory limit is allowed and clearly reported as non-distributed

### Requirement: Functions expose invocation and tool views

A function descriptor SHALL expose `asTool(options?)` and SHALL be callable through
`ctx.functions.<name>` when declared as a dependency, through the runtime handle, and through
`invokeFunction` in tests. Descriptors SHALL NOT expose a public `invoke` method, and none of these
views SHALL duplicate the function handler.

#### Scenario: Function is called from another function

- **WHEN** a handler declares `priceOrder` under `dependencies.functions` and awaits
  `ctx.functions.priceOrder(input)`
- **THEN** TypeScript infers the function input and output and the call enters the common RelKit
  invocation boundary

#### Scenario: Function is invoked from ordinary application code

- **WHEN** code outside a handler awaits `getRelkit().functions.orders.getOrder({ orderId })`
- **THEN** TypeScript infers the function input and output and the call enters the common RelKit
  invocation boundary as a `system` call

#### Scenario: Function becomes a tool

- **WHEN** `getOrder.asTool(...)` is declared
- **THEN** the resulting tool inherits the function schemas, errors, and handler target while adding
  only tool metadata

#### Scenario: Descriptor invoke is removed

- **WHEN** code calls `priceOrder.invoke(input)`
- **THEN** type-checking fails, and `relkit migrate` rewrites the call to the context or
  runtime-handle form

### Requirement: Domain-first source authoring

Application descriptors SHALL be recursively discovered beneath `src/<domain>`, with deterministic domain-prefixed source identities and one service composition point, while routes and platform configuration remain in their reserved layers.

#### Scenario: Source identity is omitted

- **WHEN** `src/orders/functions/create-order.function.ts` omits its ID
- **THEN** its ID is `orders.create-order` regardless of project root or discovery order

### Requirement: Service and integration factories are immutable public descriptors

The public API SHALL provide `defineService`, `defineServiceRoutes`, `defineDatabase`, `defineEntity`, `defineView`, and `defineBetterAuthService` with inferred immutable types and SHALL reject removed service middleware, eager data-model, Drizzle service and model, and Better Auth adapter forms.

#### Scenario: Removed authoring API is used

- **WHEN** application source uses `defineServiceMiddleware`, `defineDataModel`, `defineDrizzleService`, `defineModel`, or `betterAuthAdapter`
- **THEN** type checking or compilation fails and the diagnostic or the changelog identifies the replacement

### Requirement: Event contracts, publishers, and event functions are distinct

RELKIT SHALL expose contract-only `defineEvent`, callable `defineFunction`, and event-only `defineEventFunction` primitives; normal and event functions SHALL declare exact publishable event IDs through `publishes`, and only those IDs SHALL appear in `context.events`.

#### Scenario: Event relationship is authored

- **WHEN** an application defines an event, a publisher, and an event function using known registry IDs
- **THEN** the publisher can publish through its narrowed context and the event function receives the parsed event input without exposing direct invocation or tool conversion

#### Scenario: Invalid event-only fields are authored

- **WHEN** `defineEventFunction` declares `input`, `output`, `tool`, or `trigger`
- **THEN** type checking and compilation reject the field with a source-located correction

### Requirement: defineApp is the canonical application contract

`defineApp` SHALL remain the sole immutable application configuration constructor. It SHALL accept `database`, `cache`, `storage` and `providers`, each an object of named entries, and environment, telemetry, server, Inspector and check options. `inspector: true` SHALL equal `inspector: { enabled: true }`. It SHALL NOT accept `compatibility`.

#### Scenario: Direct cache binding is authored

- **WHEN** an application declares `cache: { default: redis() }`
- **THEN** type inference retains the Redis adapter contract and normalization creates the entry `default`

#### Scenario: Multiple cache bindings are authored

- **WHEN** `cache` is a map containing `requests` and `timeline`
- **THEN** logical cache descriptors can select either entry and no environment-specific provider branch is needed

#### Scenario: The legacy jobs switch is authored

- **WHEN** an application declares `compatibility: { legacyJobs: true }`
- **THEN** type checking and `relkit check` reject the key

#### Scenario: Inspection is explicitly enabled

- **WHEN** defineApp includes inspector with enabled true and omits connection
- **THEN** it selects only a development bridge on 127.0.0.1 with OS-selected port 0, without starting or requiring the UI/store

#### Scenario: Legacy UI port is supplied

- **WHEN** configuration supplies inspector.port
- **THEN** validation rejects it with guidance to use connection.host/connection.port for the bridge and standalone command settings for UI port 3210

### Requirement: Complete application descriptor surface

The public authoring API SHALL support the existing application concepts plus provider bindings, local sources, infrastructure sources, static integration descriptors, telemetry exporters, deployment engine/host descriptors, and explicit test replacements without exposing runtime clients or implementation import paths.

#### Scenario: Full canonical fixture is authored

- **WHEN** the commerce fixture declares application, domain, HTTP, async, resource, model, telemetry, local, and deployment concepts
- **THEN** every declaration is a branded value-free descriptor and application code performs no runtime registration

### Requirement: Public trace namespace

Function and authored-middleware contexts, including tool/event/job handlers, SHALL expose ctx.trace.span(name, callback), span(name, options, callback), event(name, attributes) and setAttributes(attributes). Span SHALL return a Promise preserving callback results/errors and activate its child context. Attributes SHALL accept only strings, finite numbers and booleans; custom kind SHALL default to internal with optional client. Reserved framework identity SHALL be immutable.

#### Scenario: No recording context exists

- **WHEN** code invokes the trace API without recording context
- **THEN** span still runs the callback exactly once and metadata methods are no-ops

#### Scenario: Span already completed

- **WHEN** retained asynchronous code attempts to mutate a completed span
- **THEN** its final metadata remains unchanged

### Requirement: Ordinary authoring has no optional execution dependency

Generic application, function, route, service and agent declarations SHALL remain usable without unselected execution SDKs or user-written Effect. SDK-native helpers and public types SHALL be imported through their explicit integration rather than disguised as vendor-neutral contracts.

#### Scenario: Backend authoring is typechecked

- **WHEN** a minimal REST/RPC application consumes packed public declarations
- **THEN** it needs no LangChain, LangGraph, LangSmith, DeepAgents, frontend, inspector storage or deployment SDK unless explicitly selected

### Requirement: Inspection selection is independent of installation

Omitted or false inspection SHALL create no listener, worker, database, process or discovery file. Installing the tool SHALL NOT enable inspection. Production builds SHALL exclude rich inspection registration even if configuration or legacy environment overrides attempt to enable it.

#### Scenario: Installed tool remains disabled

- **WHEN** the application has the tool installed but no enabled inspector configuration
- **THEN** ordinary backend behavior works with none of the inspection resources acquired

#### Scenario: Production attempts to enable inspection

- **WHEN** production starts with inspector enabled or RELKIT_INTERNAL_ENDPOINTS set
- **THEN** the bridge and rich inspector APIs remain absent while independently owned core endpoints retain their required behavior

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

### Requirement: Route response options

A function route SHALL be able to set the response status, headers and cookies from its route
definition, using the function's output, without changing the function.

#### Scenario: Created resource

- **WHEN** a route sets status 201 and a `Location` header from the function's output
- **THEN** the response carries both, and the function stays callable from jobs and tools

### Requirement: Typed middleware data

Middleware SHALL be able to declare a schema for the data it provides, and routes SHALL be able to map
that data into their function's input. Hono-style middleware SHALL remain available for raw HTTP
concerns.

#### Scenario: Tenant from middleware

- **WHEN** tenant middleware provides `tenantId` and a route maps it into the function input
- **THEN** the function receives a validated `tenantId`

### Requirement: Unknown application options are type errors

An option that `defineApp` does not accept SHALL be a type error, whether or not the call configures providers.

#### Scenario: An unknown option beside providers

- **WHEN** a `defineApp` call that configures providers also has an option `defineApp` does not accept
- **THEN** type-checking reports the unknown option

### Requirement: A mistake in a function's options is reported where it is

`defineFunction` SHALL be one call signature, so that a value of the wrong type in its options is one type error on that value, on every supported compiler, whether or not the function declares dependencies. While the `dependencies` object is being typed, an editor SHALL suggest the dependency kinds.

#### Scenario: A wrong value in a function with dependencies

- **WHEN** a function that declares dependencies has one option value of the wrong type
- **THEN** type-checking reports one error, on that value, and none in the handler

#### Scenario: Dependency kinds are suggested

- **WHEN** a developer asks for suggestions for a property name inside `dependencies`
- **THEN** the editor offers the kinds that are not yet written

### Requirement: An unknown option of a function, task or job is one error on its key

`defineFunction`, `defineEventFunction`, `defineTask` and `defineJob` SHALL report an option they do not accept as one type error on that key, whose text names the key. The removed option `publishes` SHALL be reported with a text that names `dependencies.events`, and SHALL NOT be suggested.

#### Scenario: A misspelled option

- **WHEN** a function is defined with `timeout` instead of `timeoutMs`
- **THEN** type-checking reports one error, on `timeout`, that names it

### Requirement: Task and route forms share one signature

`defineTask` and `defineRoute` SHALL each be one call signature for their forms, so that an editor suggests every value of the option that selects the form, the handler's context follows the chosen form, and an option of the wrong type is one type error on that option on every supported compiler.

#### Scenario: Execution values are suggested

- **WHEN** a developer asks for suggestions inside the quotes of `execution`
- **THEN** the editor offers `durable` and `retryable` on every supported compiler

#### Scenario: A wrong option in a function route

- **WHEN** a route with a `target` has an option of the wrong type
- **THEN** type-checking reports one error, on that option

### Requirement: Feature connections are typed by the application's entries

The generated context registry SHALL carry the entry names of the application per kind. `connection` in
`defineCache`, `defineBucket`, `defineChannel`, `defineEvent`, `defineEventFunction`, `defineJob`,
`defineDatabase` and `defineEmail`, and `model` and `state` in `defineAgent`, SHALL accept only the names
that can serve that feature. Where the registry carries no names, any string SHALL be accepted.

#### Scenario: Names are suggested

- **WHEN** a developer asks for suggestions inside the quotes of `connection` in a bucket of an application with two `storage` entries
- **THEN** the editor offers both keys

#### Scenario: A wrong name

- **WHEN** `connection` names an entry the application does not declare
- **THEN** type-checking reports one error on that property

#### Scenario: No registry

- **WHEN** a descriptor is defined where no generated registry declares names
- **THEN** any string is accepted as `connection`

#### Scenario: The database service takes a database entry

- **WHEN** an application declares `database: { default: postgres(), documents: mongo() }` and a
  `defineDatabase` sets `connection`
- **THEN** the editor offers `default` and `documents`, and a `cache` or `storage` key is a type error

#### Scenario: An email takes an email entry

- **WHEN** an application declares `providers: { default: inngest(), email: resend() }` and a `defineEmail`
  sets `connection`
- **THEN** the editor offers `email`, and `default` is a type error

### Requirement: One picker prop and unchanged signatures

`profile`, `service` and `stateProfile` SHALL NOT exist on features after the removal. The `define…` functions
SHALL keep one options object.

#### Scenario: A removed prop

- **WHEN** a bucket is defined with `profile` after the removal
- **THEN** type-checking reports one error on that key and names `connection`

### Requirement: Email and PDF descriptors are plain TypeScript data

`defineEmail` and `definePdf` descriptors SHALL be plain `.ts` files that hold no JSX and import no
template. The JSX SHALL live in `.tsx` files under `src/templates/emails/` and `src/templates/pdfs/`, in
every application layout. The two folders SHALL be separate, so an email and a PDF MAY share a name.

#### Scenario: A descriptor without JSX

- **WHEN** `emails/order-receipt.email.ts` imports only `defineEmail` and a schema library
- **THEN** it is a complete email descriptor, and evaluating it loads no template and no `react` module

#### Scenario: An email and a PDF share a name

- **WHEN** a service has `emails/invoice.email.ts` and `pdfs/invoice.pdf.ts`
- **THEN** the first uses `src/templates/emails/invoice.tsx` and the second `src/templates/pdfs/invoice.tsx`

### Requirement: A descriptor finds its template by name

A descriptor in `emails/<name>.email.ts` SHALL use `src/templates/emails/<name>.tsx`, and one in
`pdfs/<name>.pdf.ts` SHALL use `src/templates/pdfs/<name>.tsx`, with no import to write. `template` SHALL be
an optional string that names another template of the same kind, and SHALL accept only registered template
names where the registry carries them. A template name SHALL be unique in the application.

#### Scenario: No template option

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` sets no `template`
- **THEN** it renders with `src/templates/emails/order-receipt.tsx`

#### Scenario: A named template

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** it renders with `src/templates/emails/order-receipt.tsx`

#### Scenario: A misspelled name

- **WHEN** a descriptor sets `template: "order-reciept"` and no template has that name
- **THEN** type-checking reports one error on `template`, and the editor offers the registered names inside
  the quotes

#### Scenario: A template of another service's email

- **WHEN** an email of `billing` sets `template: "order-receipt"`, the template an email of `orders` uses
- **THEN** both emails render with `src/templates/emails/order-receipt.tsx`

### Requirement: Shared template pieces are ordinary imports

Layout and brand pieces that templates share SHALL live in a subfolder under `src/templates/`, by convention
`src/templates/emails/components/` for emails and `src/templates/pdfs/blocks/` for PDFs, and SHALL be
imported by templates like any module. They SHALL NOT be found by name and SHALL NOT appear in the template
registry. Nothing of an email or a PDF SHALL need a file under `src/platform`.

#### Scenario: A shared layout

- **WHEN** two templates import `EmailLayout` from `src/templates/emails/components/email-layout.tsx`
- **THEN** both render inside it, `relkit check` reports no boundary error, and `email-layout` is not a
  registered template name

### Requirement: A template names its descriptor by id

A template SHALL type its props with `TemplateProps<"<id>">`, where the id is that of the email or the PDF
it renders, and SHALL NOT import a file of a service. Where the registry carries the ids, the editor SHALL
offer them inside the quotes and an id no descriptor has SHALL be a type error.

#### Scenario: Props from the id

- **WHEN** `src/templates/emails/order-receipt.tsx` declares `props: TemplateProps<"orders.receipt">`
- **THEN** `props` has the input type of the email `orders.receipt`, and the file imports nothing from
  `src/services`

#### Scenario: A misspelled id

- **WHEN** a template declares `props: TemplateProps<"orders.reciept">` and no email has that id
- **THEN** type-checking reports one error on the id, and the editor offers the registered ids inside the
  quotes

#### Scenario: A service is moved

- **WHEN** the `orders` service moves to another folder and keeps its ids
- **THEN** no template changes

### Requirement: Emails and PDFs are not service members

`defineService` SHALL NOT accept emails or PDFs. Email and PDF descriptors SHALL be discovered by the
compiler and reached through `dependencies`, as buckets and caches are. Adding one SHALL NOT change
`service.ts`.

#### Scenario: An email is added to a service

- **WHEN** a developer adds `emails/order-receipt.email.ts` to the `orders` service
- **THEN** the email is part of the graph and `service.ts` is unchanged

#### Scenario: An email is listed on the service

- **WHEN** `defineService` receives `emails: { orderReceipt }`
- **THEN** type-checking reports one error on `emails`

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

### Requirement: Hooks are a dependency kind

`dependencies` SHALL accept `hooks`, a list of hook names, on every descriptor that accepts
`dependencies`, and the handler context SHALL expose each listed hook as
`context.hooks.<service>.<name>`, a function from the hook's input to a promise of its output. A hook
SHALL be reachable only from the service that declares it. The kind SHALL be Labs.

#### Scenario: A hook that is not listed

- **WHEN** a handler calls `context.hooks.moyasar.getCustomer` without listing it
- **THEN** type-checking reports that `hooks` is not on the context

#### Scenario: A hook of another service

- **WHEN** a function of `orders` lists `"moyasar.getCustomer"`
- **THEN** `relkit check` fails with `RELKIT_DEPENDENCY_PRIVATE`

### Requirement: Props are read from the context

The handler context of a function, task, job, event function and middleware of a service declared with
`exportService` SHALL carry `props`, the validated values of the export's `props` schema. In every
other service `props` SHALL NOT be on the context.

#### Scenario: Middleware reads a prop

- **WHEN** middleware of an exported service reads `relkit.props.ignorePaths`
- **THEN** it has the type the schema gives it

#### Scenario: An ordinary service

- **WHEN** a function of a service without `export.ts` reads `context.props`
- **THEN** type-checking reports that `props` does not exist

### Requirement: A service can own middleware

`defineMiddleware(options)` without a path SHALL define middleware owned by the service whose
`middleware/` folder holds the file, named `<service>.<word>` after its export, and `defineService`
SHALL accept `middleware`, the list of those names. Its `dependencies` SHALL reach the members of its
own service as a function's do. It SHALL run only where a middleware file mounts it. The form SHALL be
Labs.

#### Scenario: Owned middleware calls its own function

- **WHEN** `src/services/posthog/middleware/track.middleware.ts` exports `track` with
  `dependencies: { functions: ["posthog.capture"] }` and `posthog` lists `middleware: ["posthog.track"]`
- **THEN** it compiles as `posthog.track` and `relkit.functions.posthog.capture` is typed in its handler

#### Scenario: Middleware without a path outside a service

- **WHEN** `src/routes/middleware/track.middleware.ts` calls `defineMiddleware({ handler })`
- **THEN** compilation fails and asks for a path or a move into a service's `middleware/` folder

#### Scenario: Not listed by its service

- **WHEN** a service's `middleware/` folder exports `track` and `defineService` does not list it
- **THEN** `relkit check` fails and names the `middleware` list

### Requirement: Middleware is mounted by name

`defineMiddleware(path, name)` SHALL mount the middleware a service owns under that name at `path`.
The name SHALL be typed from the registry, and `http.from` SHALL read the data the named middleware
provides. The handler and options forms SHALL stay valid.

#### Scenario: A wrong name

- **WHEN** a middleware file has `defineMiddleware("*", "analytics.trak")`
- **THEN** type-checking reports the name and `relkit check` fails with `RELKIT_MISSING_TARGET`

#### Scenario: A plain handler from a package

- **WHEN** a middleware file has `defineMiddleware("*", securityHeaders)` with a function from an npm
  package
- **THEN** it compiles and runs as handler middleware does today

### Requirement: Notifications are a dependency kind

`dependencies` SHALL accept `notifications`, a list of notification names or of service names, typed from the
application's notifications. A notification SHALL NOT be a member of `defineService`. A dependency on a
notification of another service SHALL follow the rule of emails.

#### Scenario: A listed notification

- **WHEN** a function lists `"orders.orderShipped"` under `dependencies.notifications`
- **THEN** `context.notifications.orders.orderShipped.send` takes that notification's input type, and a user
  ID or a list of them as `to`

#### Scenario: A misspelled name

- **WHEN** a function lists `"orders.orderShiped"`
- **THEN** type-checking reports one error on the name

### Requirement: A push connection is typed by the application

`connection` of a notification's push SHALL accept only the keys of `providers.push`.

#### Scenario: A job service as a connection

- **WHEN** a push sets `connection` to the key of a job service
- **THEN** type-checking reports one error on it

### Requirement: Provider options and audiences are typed by the selected entry

`channels.push.provider` and, for a broadcast, `to` of `send` SHALL be typed from the adapter of the
`providers.push` entry the notification selects.

#### Scenario: Another provider's field

- **WHEN** a notification whose entry is `fcm()` sets `provider: { android_channel_id: "orders" }`
- **THEN** type-checking reports one error on that key

#### Scenario: Another provider's audience

- **WHEN** a broadcast whose entry is `onesignal()` is sent with `to: { provider: { topic: "news" } }`
- **THEN** type-checking reports one error on `topic`

#### Scenario: Two entries

- **WHEN** `providers.push` holds `fcm()` as `app` and `onesignal()` as `news`, and a broadcast sets
  `connection: "news"`
- **THEN** its `to` takes OneSignal's audiences and not a topic
