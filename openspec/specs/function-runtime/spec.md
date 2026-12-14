## Purpose

Defines the single invocation engine, internal lifecycle kernel, public context bridge, and deterministic test controls used by every RelKit execution source.

## Requirements

### Requirement: One common function engine

Callable descriptors, HTTP routes, explicitly legacy function-target job attempts, event deliveries, tool calls and generated function-based agent invocations SHALL retain the same function pipeline. Task-backed jobs SHALL enter a distinct task execution lifecycle sharing context/validation/trace primitives but SHALL NOT be disguised as function invocations or bypass their task engine. A function invoked by a task SHALL still use normal function validation and policies without checkpointing.

#### Scenario: Handler is invoked from different sources

- **WHEN** the same function is triggered through `invoke`, over HTTP, and by an explicitly legacy function-target job
- **THEN** each invocation receives the same input/output validation, managed-dependency enforcement, error normalization, lifecycle, service policy, and telemetry semantics with only its source metadata differing

### Requirement: Worker context is recreated and existing module owners remain authoritative

Tasks SHALL recreate safe registered database/auth/constants/prompts and declared agents/events/buckets/cache clients in their worker generation. Original request objects, transactions, sessions, cookies and secrets SHALL not be serialized to delayed work. Function calls and events may repeat on task replay; accepted child triggers SHALL remain independent. Agent continuation and checkpoint ownership SHALL remain in the existing agent subsystem.

#### Scenario: Task resumes after two days

- **WHEN** the original HTTP process and database transaction no longer exist
- **THEN** the task has fresh worker-safe clients and its original accepted canonical input

#### Scenario: Agent tool triggers background work

- **WHEN** an approved function tool validates and triggers a task
- **THEN** it returns a handle while retaining tool approval and configured service/resource policy

### Requirement: Graph and manifest verification before registration

The engine SHALL verify supported contract versions, graph hash equality, and a unique executable handler for every function before constructing an activatable registry.

#### Scenario: Duplicate or missing handler registration

- **WHEN** a manifest registers a function zero times or more than once
- **THEN** runtime construction fails before readiness or traffic acceptance

### Requirement: Validated invocation boundary

The engine SHALL validate input before `onBefore`, validate the value returned by `onBefore` before handler admission, validate handler output before `onAfter`, validate the value returned by `onAfter` before returning it, validate declared error data before exposure, and treat invalid handler or hook output as an internal defect rather than client input failure.

#### Scenario: Invalid input arrives

- **WHEN** invocation input does not satisfy the function schema
- **THEN** no hook or handler is called and the caller receives the source-appropriate validation failure

#### Scenario: Before hook returns invalid input

- **WHEN** `onBefore` resolves to a value outside the declared input schema
- **THEN** the handler is not called and the invocation is recorded as a safe unexpected defect

#### Scenario: Handler returns invalid output

- **WHEN** a handler resolves to a value outside its declared output schema
- **THEN** `onAfter` is not called and the invocation is recorded as a safe unexpected defect

#### Scenario: After hook returns invalid output

- **WHEN** `onAfter` resolves to a value outside the declared output schema
- **THEN** the invocation is recorded as a safe unexpected defect and raw internal detail is not exposed

### Requirement: Function lifecycle hooks use the common engine

Optional function `onBefore` and `onAfter` hooks SHALL run once within the owning function invocation, use its context and declared dependencies, and apply for every invocation source.

#### Scenario: Successful service member invocation

- **WHEN** a service member with both hooks completes successfully
- **THEN** execution order is service-before, function-before, handler, function-after, service-after

#### Scenario: Function execution fails

- **WHEN** `onBefore` or the handler fails
- **THEN** `onAfter` does not run and the common engine normalizes the failure

### Requirement: Internal Effect execution without public leakage

Each handler SHALL execute inside a managed internal Effect fiber that provides scopes, interruption,
deadlines, typed internal failures, logging, tracing, concurrency primitives and deterministic clock
behavior. The `relkit` main entry point SHALL expose none of those Effect types, and a handler that
returns an Effect SHALL run in the same fiber with the same semantics as a Promise handler.

#### Scenario: Plain async handler executes

- **WHEN** an application handler returns a Promise
- **THEN** the engine runs it in the active generation scope and returns its validated result through
  a Promise-based public API

#### Scenario: Effect handler executes

- **WHEN** an application handler returns an Effect
- **THEN** the engine runs it in the active generation scope with the same cancellation, tracing and
  error mapping as a Promise handler

### Requirement: Context-preserving invocation bridge

Managed-resource operations and nested descriptor invocation SHALL attach current identity/trace, propagate caller cancellation/deadline to the operation, normalize failures, enforce declared managed aliases and record observed relationships. Direct function calls SHALL need no declaration. Direct task/job submission SHALL resolve within active invocation-local jobs bindings with the same security/validation policy as declared context submission. Accepted tasks SHALL detach from the caller signal/deadline and use worker lifetime.

#### Scenario: Child provider call is cancelled

- **WHEN** an invocation is interrupted while awaiting a declared provider operation
- **THEN** the provider operation receives cancellation and its child span remains correlated with the parent invocation

#### Scenario: Undeclared managed dependency is forged

- **WHEN** forged runtime input attempts to access a task, job, event, bucket, cache, or agent dependency not declared on the function
- **THEN** the bridge rejects access even if TypeScript checks were bypassed

#### Scenario: Function descriptor is invoked

- **WHEN** a handler invokes an imported function descriptor that was not repeated in its dependency map
- **THEN** the bridge resolves the descriptor through the active function registry and records the child call

### Requirement: End-to-end cancellation and deadlines

HTTP disconnects, explicit timeouts, generation draining, and shutdown SHALL interrupt the invocation fiber and abort the public `ctx.signal`; child calls SHALL inherit the earliest effective deadline and cancellation.

#### Scenario: Function timeout expires

- **WHEN** a handler exceeds its effective timeout
- **THEN** its signal is aborted, its work is interrupted, the result is classified as timeout, and bounded cleanup runs

### Requirement: Distinct safe failure categories

The runtime SHALL distinguish declared application errors, provider failures, cancellation, timeout, and unexpected defects; development telemetry MAY retain redacted diagnostic detail, but external callers SHALL receive only safe envelopes permitted by the source mapping.

#### Scenario: Unknown exception is thrown

- **WHEN** a handler throws an undeclared exception
- **THEN** the runtime records a defect with internal correlation data and returns a generic safe failure

### Requirement: Function admission and recursion policy

The engine SHALL enforce per-generation per-function concurrency before handler admission, combine function and trigger limits by using the stricter effective value, and deny direct recursion or prohibited direct-call cycles by default.

#### Scenario: Concurrency is exhausted

- **WHEN** active invocations reach the effective limit
- **THEN** later invocations wait or fail according to the documented admission policy without being counted as active prematurely

#### Scenario: Direct recursion is attempted

- **WHEN** a function directly re-enters itself or a prohibited call cycle
- **THEN** the engine rejects the invocation with a safe policy failure

### Requirement: Parent and child invocation identity

Nested function descriptor calls SHALL create distinct child invocation IDs while inheriting trace, deadline, cancellation, correlation, and active service policy from the parent.

#### Scenario: Function calls function descriptor

- **WHEN** a handler awaits another function's `invoke(input)` operation
- **THEN** the resulting trace shows a child invocation with its own ID and the same trace ID without requiring `context.functions`

### Requirement: Managed generation lifecycle

Environment resolution, graph-required binding construction, handler/resource/trigger registration, internal APIs, readiness, traffic activation, draining, and binding release SHALL occur in dependency order, and shutdown SHALL stop new work before releasing acquired bindings in reverse order. Failure of one binding SHALL not construct or expose unrelated bindings.

#### Scenario: Provider construction fails

- **WHEN** a required bucket binding fails validation or connectivity
- **THEN** the generation never becomes ready, acquired bindings are released, and cache, jobs, events, models, and observability credentials are not supplied to it

### Requirement: Framework logging uses approved sinks

Framework and CLI logs SHALL enter the internal structured logging service, and direct console or process stream writes SHALL occur only inside final logger sinks.

#### Scenario: Invocation emits an application log

- **WHEN** a handler calls `ctx.log.info` with fields
- **THEN** the record receives invocation, trace, component, and redaction annotations before any configured sink sees it

### Requirement: Descriptor invocation selects the correct engine

Calls through `ctx.functions.<name>` SHALL use the current invocation scope, calls through a runtime
handle SHALL use that handle's application, and `invokeFunction` in tests SHALL use an isolated
standalone instance of the common invocation kernel. No call SHALL fall back to a process-global
default application.

#### Scenario: Invoke runs inside an application invocation

- **WHEN** a handler calls `ctx.functions.priceOrder(input)`
- **THEN** the active generation registry, providers, hooks, parent identity, service policy,
  deadline, cancellation, and observability are reused automatically

#### Scenario: Invoke runs outside an application invocation

- **WHEN** a unit test calls `invokeFunction(fn, input)` without an active RelKit invocation
- **THEN** the standalone kernel validates input/output/errors, supplies the public
  logging/time/signal context, applies descriptor limits and bound service policy, and returns the
  typed result

#### Scenario: Standalone function needs an application provider

- **WHEN** standalone execution attempts to use a declared provider-backed dependency without a
  configured fake or runtime handle
- **THEN** invocation fails with a clear dependency-configuration error rather than selecting an
  arbitrary running application

#### Scenario: Applications execute concurrently

- **WHEN** two application runtimes invoke functions concurrently in one process
- **THEN** asynchronous invocation scope selects the correct runtime for each call with no
  process-global default-runtime leakage

### Requirement: Dynamic invocation cycles are bounded at runtime

The engine SHALL track the active descriptor invocation chain and reject direct recursion and prohibited dynamic cycles before admitting the repeated target, regardless of whether a static call relationship exists in the canonical graph.

#### Scenario: Dynamic two-function cycle occurs

- **WHEN** function A invokes function B and B attempts to invoke A in the same active chain
- **THEN** the repeated invocation is rejected as a safe recursion-policy failure and no unbounded stack or invocation loop is created

### Requirement: Dynamic function calls produce observed edges

Each successful attempt to invoke one function descriptor from another SHALL emit an observed `calls-function` relationship without mutating the canonical graph or requiring a declared function edge.

#### Scenario: Direct descriptor call completes

- **WHEN** `getOrder` invokes `getProduct`
- **THEN** telemetry and the inspector can show the caller, callee, parent/child invocations, and service identities while the application graph hash remains unchanged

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

### Requirement: Event functions are enforced event-only functions

Event functions SHALL use the common function engine with `invocationMode: "event-only"`, SHALL accept only event delivery or replay sources, and SHALL reject direct, nested, HTTP, service, job, schedule, tool, agent, conversion, or forged-reference invocation paths at type, compilation, registration, and runtime boundaries.

#### Scenario: Event delivery invokes an event function

- **WHEN** a provider delivers or replays the configured event
- **THEN** the common engine validates the payload, supplies event delivery context, and accepts a successful void result or declared error result

#### Scenario: Non-event path targets an event function

- **WHEN** any callable or trigger path other than event delivery/replay targets an event-only function
- **THEN** the nearest trusted boundary rejects it without running the handler

### Requirement: Publication clients are explicitly narrowed

Normal and event functions SHALL receive event publisher clients only for unique known IDs declared in `publishes`, and runtime access SHALL enforce the same permission when static typing is bypassed.

#### Scenario: Event function republishes its consumed event

- **WHEN** an event function lists its consumed event in `publishes`
- **THEN** the matching context client is available and publishes with preserved invocation causation

#### Scenario: Consumed event is not declared for publication

- **WHEN** an event function does not list its consumed event in `publishes`
- **THEN** that event is absent from its typed context and runtime access is rejected

### Requirement: Runtime resolves only required static integrations

Generation startup SHALL validate the complete activation fingerprint, resolve binding-local configuration by the provider precedence contract, load only graph-required statically planned integrations, construct each selected binding once, and preserve readiness, cancellation, draining, and reverse-order release.

#### Scenario: Unused binding is misconfigured

- **WHEN** the graph does not require that binding
- **THEN** its integration is not imported or constructed and its missing values do not affect readiness

#### Scenario: Integration identity differs at runtime

- **WHEN** a loaded module reports metadata inconsistent with its plan entry
- **THEN** the generation never becomes ready and already acquired bindings are released

### Requirement: Test provider behavior is explicit

`@relkit/testing` SHALL apply only provider replacements named by capability and profile, and ordinary production registry behavior SHALL be identical regardless of environment-name strings.

#### Scenario: Required real binding lacks a replacement

- **WHEN** a test application requires a configured binding that cannot start and no fake is supplied
- **THEN** test startup fails with the binding identity instead of silently substituting an in-memory provider

### Requirement: Complete invocation span

Each invocation SHALL have one span covering validation, admission, context construction, hooks, handler, output validation and normalized outcome, completed before lease release. Explicit parents SHALL take precedence, otherwise deepest active execution context and caller invocation identity SHALL be inherited. HTTP and consumer spans SHALL NOT receive fabricated invocation IDs.

#### Scenario: Input fails validation

- **WHEN** an invocation fails before admission
- **THEN** its span records validation failure without running the handler or changing admission/recursion/error semantics

### Requirement: Async execution and logging context isolation

Promise callbacks, timers, parallel work and resumed Effect fibers SHALL retain the current execution context. Logs SHALL resolve correlation when written across generated, middleware, standalone and Effect loggers. Closing one generation SHALL NOT disable another generation's context.

#### Scenario: Nested manual work runs concurrently

- **WHEN** two requests execute nested manual spans and parallel dependency operations
- **THEN** child parentage and logs identify the deepest active span without leaking identity or sinks across requests/generations

#### Scenario: Observer fails

- **WHEN** a lifecycle observer throws or rejects
- **THEN** the application callback executes once and retains its original result or error

### Requirement: Execution dependencies are substitutable within an owning lifetime

Execution domain operations SHALL compose lazily with explicitly supplied dependencies. A caller SHALL be able to substitute deterministic implementations without domain code overriding those dependencies. Existing synchronous and Promise execution boundaries SHALL retain their results, safe errors, context propagation, and authoring contracts.

#### Scenario: Execution uses substituted dependencies

- **WHEN** an invocation is executed with deterministic clock, provider, and observation implementations
- **THEN** domain work uses those implementations throughout the owning execution without constructing replacement production dependencies

#### Scenario: Generation startup partially fails

- **WHEN** startup fails after acquiring a prefix of required resources
- **THEN** acquired resources are released once in reverse order and the generation never admits traffic

### Requirement: Execution ownership survives deferred consumption

Streaming invocation resources SHALL remain owned until consumption completes, fails, is cancelled, or times out. Admission SHALL preserve the coordinated FIFO policy and count only admitted work. Task suspension SHALL release execution resources without reporting terminal failure or completion.

#### Scenario: Consumer returns early

- **WHEN** a caller stops consuming an invocation stream
- **THEN** stream work is interrupted, owned resources and admission are released once, and completion telemetry is emitted once

#### Scenario: Native task suspends

- **WHEN** a task enters a durable wait
- **THEN** its attempt releases admission without running terminal hooks or terminal outcome counters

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
