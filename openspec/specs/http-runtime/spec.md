## Purpose

Defines observable HTTP routing, request/response conversion, internal endpoints, OpenAPI generation, and typed client behavior derived from the application graph.

## Requirements

### Requirement: Graph-driven HTTP materialization

The HTTP runtime SHALL create its route table from planned HTTP trigger nodes, register discovered path-scoped middleware before routes in canonical middleware-ID order, and keep the HTTP framework context inside the route layer.

#### Scenario: Route starts successfully

- **WHEN** a valid HTTP trigger targets a registered function
- **THEN** the runtime registers the method/path and invokes that function through the common engine with source `http`

#### Scenario: Matching middleware continues

- **WHEN** path-scoped middleware matches a request and awaits its continuation
- **THEN** the next matching middleware or route runs with standard onion ordering

#### Scenario: Matching middleware responds

- **WHEN** path-scoped middleware returns a response without continuing
- **THEN** later middleware, request mapping, and the route target do not run

### Requirement: Deterministic route precedence and collision rejection

Routes SHALL be ordered by exact static path, dynamic path, required catch-all path, optional catch-all path, and stable registration ID tie-breaker, and duplicate normalized method/runtime-path pairs SHALL fail compilation before startup.

#### Scenario: Static and parameter routes overlap

- **WHEN** `/orders/new` and `/orders/:id` both match an incoming path
- **THEN** the exact static route is selected deterministically

#### Scenario: Catch-all routes overlap

- **WHEN** dynamic, required catch-all, and optional catch-all variants can all match a path
- **THEN** the most specific route is selected using the documented precedence

#### Scenario: Normalized collision exists

- **WHEN** two routes produce the same HTTP method and normalized runtime path
- **THEN** compilation emits `RELKIT_ROUTE_COLLISION` and no server generation becomes activatable

### Requirement: Serializable request mapping execution

The runtime SHALL execute the compiled mapping model after route middleware continuation for path, query, header, cookie, JSON body, whole body, multipart, constants, nested objects, optional/default values, Hono validated values, and named transforms, and SHALL enforce content type, body size, parsing, and target input validation before function invocation.

#### Scenario: Valid mapped request arrives

- **WHEN** request values satisfy the route mapping and target function schema
- **THEN** the target receives exactly the mapped reusable input and no transport request argument

#### Scenario: Middleware supplies validated data

- **WHEN** matching middleware changes Hono validated parameter, query, header, cookie, JSON, or form data before continuing
- **THEN** route mapping uses the validated value in preference to the corresponding raw request value

#### Scenario: Matching path field is inferred

- **WHEN** `/orders/:orderId` targets a function whose input contains `orderId`
- **THEN** inference maps the path value into that input field and OpenAPI describes it as a path parameter rather than request-body data

#### Scenario: Path field is not part of business input

- **WHEN** a path parameter has no matching target-input property
- **THEN** compilation does not require an artificial function input field and request-only behavior may inspect it in route middleware

#### Scenario: Named transform executes

- **WHEN** a mapping references a declared transform ID
- **THEN** the runtime resolves the hash-matched manifest validator, applies it before target admission, and reports a safe validation failure without calling the target when it fails

#### Scenario: Malformed body arrives

- **WHEN** JSON is malformed, content type is wrong, or mapped values fail validation
- **THEN** the runtime returns the declared safe validation response, records the failure, and does not call the function

#### Scenario: Body is too large

- **WHEN** the request body is larger than the body limit that applies to the route
- **THEN** the runtime answers `413` with code `payload-too-large`, records the failure, and does not call the function

### Requirement: Path-scoped middleware matching

Middleware paths SHALL support global `*`, static segments, named `:param` segments, and a trailing `*`, and unsupported patterns SHALL fail authoring or compilation.

#### Scenario: Middleware path covers a route

- **WHEN** a middleware pattern covers every runtime path represented by a route
- **THEN** the compiled relationship is classified as `always`

#### Scenario: Middleware partially covers a catch-all route

- **WHEN** a middleware pattern covers only some runtime paths represented by a catch-all route
- **THEN** runtime matching remains request-specific and the compiled relationship is classified as `conditional`

### Requirement: Declared response mapping

The HTTP runtime SHALL convert successful values, declared errors, validation failures, rate limits,
timeouts, cancellation, authentication and access failures, unmatched routes and unexpected defects
using inferred or explicit route responses. Every error response SHALL be RFC 9457 Problem Details
with `type`, `title`, `status`, `code`, `detail`, optional `data` and `traceId`. Response bodies SHALL
be validated in development and test.

#### Scenario: Successful value is inferred

- **WHEN** a route without explicit responses returns a non-void target value
- **THEN** the runtime returns validated JSON with status `200` unless `successStatus` overrides it

#### Scenario: Void value is inferred

- **WHEN** a route without explicit responses returns void or undefined
- **THEN** the runtime returns `204` with no body

#### Scenario: Declared error maps to HTTP

- **WHEN** a target function throws a declared HTTP error
- **THEN** the response has its configured status, the `application/problem+json` content type and
  the error's `code` and `data`, and the request outcome is `declared-error`

#### Scenario: Validation fails

- **WHEN** request input fails validation
- **THEN** the response is a 422 Problem Details body with `code` set to `validation` and an `issues`
  array with paths

#### Scenario: Declared retry delay

- **WHEN** a declared error carries a retry delay
- **THEN** the response includes a `Retry-After` header

#### Scenario: Unexpected defect occurs

- **WHEN** the target produces an unexpected defect
- **THEN** the client receives a 500 Problem Details response without internal detail, while
  correlated diagnostic detail remains internal

#### Scenario: Unmatched route

- **WHEN** a request matches no route
- **THEN** the response is a 404 Problem Details body, or a 405 with an `Allow` header when the path
  exists for other methods

#### Scenario: HEAD route succeeds

- **WHEN** a `HEAD` route produces a normal successful response
- **THEN** status and headers are preserved while the response body is removed

### Requirement: Request lifecycle propagation

Every inbound application request SHALL receive a fresh local request ID and origin request ID, accept only valid W3C parent context, ignore incoming request/origin identity headers, and return x-request-id without x-trace-id. Correlation ID SHALL remain application-defined. One outermost server span SHALL cover HTTP arrival through runtime-observable response-body termination across generated host and nested routing integrations.

#### Scenario: Client disconnects

- **WHEN** a connected client closes before the response completes
- **THEN** the function signal is aborted and the request completes exactly once as cancelled

#### Scenario: Remote parent is supplied

- **WHEN** a request supplies valid traceparent and arbitrary request identity headers
- **THEN** the server span has the remote trace parent, fresh local request identity and no inferred business correlation ID

### Requirement: Versioned internal endpoints

Core liveness/readiness and activation probes SHALL remain independently owned under their established versioned application transport. Client identity, public jobs, streaming, realtime and typed RPC SHALL remain available without inspection. Rich graph/resource/diagnostic inspection and administrative APIs SHALL require the optional development bridge; historical queries SHALL belong to the tool. Production SHALL exclude rich inspection regardless of legacy environment overrides.

#### Scenario: Readiness is queried during startup

- **WHEN** required providers or registrations are not ready
- **THEN** liveness can succeed while readiness reports non-ready without exposing secrets

#### Scenario: Production protection is absent

- **WHEN** a production configuration would expose unprotected core internal endpoints
- **THEN** startup or deployment validation rejects the configuration

#### Scenario: No-example application disables inspection

- **WHEN** development verifies a generation without a sample route or inspector bridge
- **THEN** core serving proof still verifies live graph, generation, route-table and activation identity, and client identity/jobs/RPC remain functional

### Requirement: OpenAPI 3.1 from contracts

The system SHALL generate deterministic OpenAPI 3.1 from route trigger metadata, structured transport parameters, schemas, service metadata, declared errors, and response mappings rather than inspecting the live HTTP framework.

#### Scenario: Route contract is generated

- **WHEN** a valid service-member route is compiled
- **THEN** its OpenAPI operation describes the same method, path parameters, query/header values, request body, success response, validation response, and declared errors enforced at runtime and includes the service tag used by Scalar

### Requirement: Generated typed HTTP client

The compiler SHALL generate a deterministic TypeScript client exposed as an API object whose
properties mirror services and routes. Calls and hooks SHALL take those properties instead of string
keys, the error type SHALL include each declared error's `code`, `status` and `data`, catch-all
segments SHALL be encoded independently, and the client SHALL depend on neither runtime internals nor
Effect.

#### Scenario: Client calls a declared route

- **WHEN** application code calls `api.orders.get({ orderId })`
- **THEN** TypeScript infers the route input and the typed result and error unions

#### Scenario: Client calls an optional catch-all route

- **WHEN** a client call omits or supplies the optional segment array
- **THEN** it requests the correct concrete path with each supplied segment safely encoded

#### Scenario: Error code narrows the data type

- **WHEN** a call fails with a declared error
- **THEN** checking `error.code` narrows `error.data` to that error's data type

#### Scenario: Browser bundle

- **WHEN** the client is bundled for a browser
- **THEN** the bundle contains no Effect runtime

### Requirement: HTTP test surfaces

The testing package SHALL provide in-memory HTTP requests for ordinary integration tests and a real Bun listener path for disconnect, streaming, and supervisor proxy behavior.

#### Scenario: Route integration test runs

- **WHEN** a test sends an in-memory request to a test application
- **THEN** it can assert status/body plus correlated request, log, trace, and fake-provider effects without binding a port

### Requirement: Route body and file limits

The HTTP runtime SHALL enforce the route-specific body limit or configured server default on the bytes read, with or without a declared `Content-Length`, before unbounded parsing, then SHALL validate individual file byte/media-type constraints and repeated multipart fields before target invocation.

#### Scenario: Body exceeds its route limit

- **WHEN** request bytes exceed `maxBodyBytes`, whether the length is declared or the body is streamed, in development or in production
- **THEN** the runtime answers `413` with code `payload-too-large`, records the failure, and does not parse or invoke the target

#### Scenario: Repeated multipart field is valid

- **WHEN** a repeated multipart mapping receives several valid values
- **THEN** the target receives them in request order as a validated array

### Requirement: Route rate-limit enforcement

The HTTP runtime SHALL enforce route rate limits after framework request setup and before authored middleware, mapping, body parsing, and target invocation, using an isolated key/window counter and emitting safe standard headers and telemetry.

#### Scenario: Limit is exceeded

- **WHEN** one derived key exceeds the route limit during its window
- **THEN** the runtime returns `429` with retry/rate-limit headers and invokes neither middleware nor target

#### Scenario: Shared store is used

- **WHEN** two production runtime instances use the same configured cache store
- **THEN** they enforce one shared counter contract rather than independent process-local limits

### Requirement: Runtime OpenAPI and API reference

OpenAPI generation SHALL remain independent of an interactive documentation UI. The backend SHALL serve its active deterministic document under the existing protected documentation contract; interactive Scalar reference SHALL be explicitly selected with validated dependencies before readiness. Production documentation SHALL require explicit protected opt-in independently of inspection.

#### Scenario: Developer opens the API reference

- **WHEN** a valid development generation with explicitly selected API reference is active
- **THEN** the reference renders the same OpenAPI contract enforced by that generation

#### Scenario: Production opt-in lacks protection

- **WHEN** production enables API documentation without internal-endpoint authorization
- **THEN** startup or deployment validation rejects the configuration

### Requirement: HTTP request parameters are immutable transport data

An HTTP-triggered function SHALL receive immutable parameter, query, and header collections derived from the matched request, in addition to the existing framework-neutral method, URL, body, clone, and body-reader surface.

#### Scenario: Nested parameter route is invoked

- **WHEN** `/orders/:orderId/products/:productId` matches a request
- **THEN** `request.params` contains separate `orderId` and `productId` values and no framework-specific context is exposed

#### Scenario: Handler attempts request mutation

- **WHEN** application code attempts to replace or mutate parameter, query, or header collections
- **THEN** the public type contract and runtime immutability prevent the change from affecting the active request or another handler

### Requirement: Next-style dynamic names are unambiguous

A single route path SHALL NOT repeat a dynamic parameter name, and different dynamic values in one path SHALL use distinct names that remain stable across runtime matching, input mapping, OpenAPI, and generated clients.

#### Scenario: Dynamic name repeats

- **WHEN** a route resolves to `/orders/:id/products/:id`
- **THEN** compilation rejects it with a source-located duplicate-parameter diagnostic

#### Scenario: Dynamic names are distinct

- **WHEN** a route resolves to `/orders/:orderId/products/:productId`
- **THEN** compilation, runtime matching, OpenAPI, and the generated client preserve both names

### Requirement: HTTP exposes retry delay without retrying requests

When an HTTP route maps a retryable declared error with `afterMs`, the response SHALL expose a standards-compatible `Retry-After` minimum delay while the HTTP runtime SHALL NOT automatically repeat the function invocation.

#### Scenario: Retryable HTTP error is returned

- **WHEN** a route target throws a mapped retryable error with `afterMs: 1500`
- **THEN** the response includes `Retry-After` rounded up to whole seconds, the handler ran once, and the client decides whether to make another request

### Requirement: Better Auth protection precedes authored route middleware

The HTTP runtime SHALL enforce route-level authentication before authored route middleware and the
target function, exclude the auth service's own endpoints, and reuse one memoized session lookup
across middleware, access rules and function context.

#### Scenario: Protected request has no session

- **WHEN** a route with `auth: "required"` is requested without a session
- **THEN** a 401 Problem Details response is returned, and authored route middleware and the target
  function do not run

#### Scenario: Auth endpoints are requested

- **WHEN** a request targets the Better Auth endpoints
- **THEN** no route-level authentication applies to it

### Requirement: Application traffic follows complete readiness

Liveness SHALL remain available during startup. Readiness and non-internal application traffic SHALL remain unavailable until environment, selected dependency requirements, required providers and registrations, and selected database/Better Auth capabilities complete activation, and while a database service has a pending migration. Optional inspection and history failures SHALL NOT block an otherwise healthy application.

#### Scenario: Request arrives during auth startup

- **WHEN** an application request arrives before Better Auth activation completes
- **THEN** the runtime returns a not-ready response rather than invoking a raw or function route

#### Scenario: A migration is pending

- **WHEN** a request arrives while a database service has a pending migration
- **THEN** the runtime returns a not-ready response, and readiness reports `RELKIT_DB_MIGRATION_PENDING`

### Requirement: Complete HTTP boundary coverage

Raw/compiled routes, RPC, MCP, static files, startup/draining rejection, auth/limits and unmatched application requests SHALL be observed. Requests under the reserved `/_relkit` control-plane prefix, telemetry ingestion and exporter transport SHALL be excluded from application request, span and log recording. Application work initiated by an Inspector action SHALL remain observable at its function, job, event, tool or resource boundary. Middleware SHALL be inclusive child spans. Arrival, route match, mapping, validation, hooks, headers and terminal markers SHALL describe only executed stages.

#### Scenario: Middleware short circuits

- **WHEN** middleware returns without invoking its continuation
- **THEN** its inclusive span and HTTP outcome are shown without fabricated route/handler stages

#### Scenario: Inspector reads runtime metadata

- **WHEN** Inspector repeatedly reads health, graph, descriptor, runtime, API documentation or telemetry endpoints
- **THEN** those control-plane requests add no application request, span or log records

#### Scenario: Inspector initiates application work

- **WHEN** an Inspector action invokes a function or controls asynchronous work
- **THEN** the control-plane HTTP wrapper is omitted while the resulting application operation remains observable

### Requirement: Response lifecycle preserves semantics

HEAD and bodyless responses SHALL complete immediately. Other responses SHALL complete once on body EOF, error, cancellation, abort or shutdown without changing backpressure, bytes, headers, status or cancellation semantics. HTTP completion SHALL NOT wait for asynchronous event/job work.

#### Scenario: Streaming response pauses

- **WHEN** a response body remains open after headers
- **THEN** the request remains active until its observed body terminates, without claiming proof of remote socket delivery

### Requirement: Server RELKIT client propagation

Server-side RELKIT client calls SHALL create client spans, inject W3C headers from the active span, and finish on headers or failure without consuming the body. Browser/default client exports SHALL remain free of server runtime imports.

#### Scenario: Client is reused across requests

- **WHEN** a cached client is called under two concurrent parent spans
- **THEN** each request propagates its own current parent and global fetch is unchanged

### Requirement: Jobs RPC shares security and transport negotiation

Exposed job procedures SHALL use the existing RPC namespace/transports, identity/session contract and origin/CSRF protections. Name-to-ID dispatch SHALL verify that each run belongs to the selected job and authorized scope. Schema/callback authentication SHALL precede worker or client dispatch. Jobs capability negotiation SHALL reject incompatible protocol/contract versions without replacing existing routes, realtime or agent capabilities.

#### Scenario: Forged operation over alternate transport

- **WHEN** a client manually sends an omitted job operation over HTTP or websocket
- **THEN** both transports reject it before native work

#### Scenario: Stale public fingerprint

- **WHEN** an old client attempts a job write after a name/contract change
- **THEN** the identity/contract precondition fails rather than routing to an unrelated job

#### Scenario: Task input transforms at the RPC boundary

- **WHEN** generated HTTP or websocket job RPC accepts caller input requiring a business transform
- **THEN** transport envelope validation and shared admission apply that transform only once and authorization receives its canonical value

### Requirement: Job watch proxy validates and projects every native frame

The default browser watch SHALL use authorized server-proxied normalized frames. A browser SHALL never receive provider secrets, task handlers, server config, raw private native frames or broad native tokens. Direct-native access, if later certified, SHALL require exact run/job/stream/projection-scoped short-lived credentials and the same watch interface; otherwise proxy remains required.

#### Scenario: Native metadata has secret fields

- **WHEN** a native update includes private input or provider error detail
- **THEN** the proxy validates and projects before serialization and returns only the approved fields

### Requirement: Transport workflows use substitutable execution dependencies

HTTP and RPC transport workflows SHALL delegate domain work through caller-owned execution dependencies, preserving synchronous application construction, Promise engine interfaces, middleware ordering, authorization, safe error mapping, and existing transport frames.

#### Scenario: Transport invokes a substituted domain implementation

- **WHEN** a request runs against deterministic execution dependencies
- **THEN** the transport uses those dependencies while applying the existing input, identity, authorization and response contracts

### Requirement: Accepted execution and observation have distinct lifetimes

Accepted agent work SHALL belong to its generation rather than an observing request. Closing observation SHALL release its stream resources without cancelling accepted work. Generation retirement SHALL terminate generation-owned execution. Response records and spans SHALL finish once at body completion/cancellation, or immediately for bodyless responses.

#### Scenario: Agent SSE observer disconnects

- **WHEN** a client disconnects after agent work has been accepted
- **THEN** observation closes while accepted work remains available for later replay

#### Scenario: Authorization expires during observation

- **WHEN** authorization or a job watch grant becomes invalid during streaming
- **THEN** the next protected observation is rejected under the existing safe mapping and cursor scope contract

#### Scenario: Response body is cancelled

- **WHEN** the host cancels a streamed response body
- **THEN** body resources are released and one terminal request event and root span completion are recorded

### Requirement: Lazy routes retain fully validated HTTP semantics

Development SHALL permit on-demand loading of route executable implementations from an already fully validated generation. Complete route contracts, collisions, precedence, middleware relationships, and required application registrations SHALL be validated before activation. The readiness route's execution dependencies SHALL be ready before probing. Deferred implementation loading SHALL preserve common-engine execution, auth, rate limits, request/response validation, middleware order, tracing, and complete provider readiness.

#### Scenario: An unrelated route has not been materialized

- **WHEN** the prepared backend serves its readiness route before another route implementation is loaded
- **THEN** the first response executes its real validated target and the unrelated route loads on its first request using the same validated generation

#### Scenario: Static and dynamic routes load at different times

- **WHEN** matching routes have different executable loading states
- **THEN** selection still follows canonical precedence rather than whichever implementation has loaded first

#### Scenario: Protected route is requested for the first time

- **WHEN** a caller without a valid session requests a deferred protected route
- **THEN** existing auth protection prevents authored middleware and target invocation without bypassing protection during loading

#### Scenario: A route is invalid before preparation

- **WHEN** any route has a collision, invalid mapping, missing target, or semantic/type error
- **THEN** preparation cannot certify the generation even when the invalid route is not the first readiness route

### Requirement: Deferred loading has generation-specific ownership

Concurrent first requests for a deferred implementation SHALL share one per-generation initialization. Shared executable modules SHALL retain one identity. Loading SHALL use verified immutable generation inputs and SHALL remain cancellable within generation shutdown. Failed loading SHALL produce the existing safe failure response and correlated diagnostic without a fabricated successful route response or duplicate side effects.

#### Scenario: Concurrent requests first reach one route

- **WHEN** multiple requests need the same unmaterialized implementation
- **THEN** it initializes once for that generation and each request preserves its own execution context and cancellation

#### Scenario: Deferred implementation fails

- **WHEN** import, integrity verification, or initialization fails
- **THEN** requests receive a safe error, the failure is correlated, and other loaded routes remain available

#### Scenario: Generation retires during loading

- **WHEN** a generation is replaced or shut down while an implementation load is pending
- **THEN** the load remains owned by that generation, pending work is finalized within the drain bound, and its result cannot enter the replacement generation

#### Scenario: Typed RPC is the only optional transport selected

- **WHEN** concurrent requests initialize typed RPC without MCP, AG-UI, Scalar or agents installed
- **THEN** only selected implementation loading occurs, initialization is single-flight per generation, request contexts stay isolated and retired generations join disposal

### Requirement: Development serving proof identifies the active graph

Backend readiness SHALL establish that current environment, required providers, registrations, graph/cohort, and HTTP dispatch are active. Generated example projects SHALL prove readiness through a safe real generated application route and its expected status/body. Fullstack SHALL use API `/hello`. Without examples, a protected development endpoint SHALL return live generation, graph, activation, and route-table identity only after the active engine and HTTP registrations are ready. Liveness, static artifact responses, or a readiness banner SHALL not constitute serving proof.

#### Scenario: No-examples project becomes ready

- **WHEN** a generated project without example routes is probed through its public development address
- **THEN** successful graph-serving readiness identifies the actual active generation and its verified graph/dispatch cohort

#### Scenario: Endpoint is queried too early

- **WHEN** required application initialization or registration is incomplete
- **THEN** graph-serving readiness stays non-ready rather than returning a successful static snapshot response

#### Scenario: Old child still answers

- **WHEN** a response identifies a previous generation or an unexpected graph/cohort
- **THEN** that response cannot qualify as readiness of the launched command

### Requirement: Optional HTTP features are validated independently

MCP, AG-UI and interactive documentation SHALL be isolated optional entrypoints with selected dependency requirements. Ordinary REST/RPC SHALL retain Hono and essential oRPC behavior without those SDKs. Selected feature failures SHALL be diagnosed before readiness rather than first business use.

#### Scenario: Each optional feature is selected separately

- **WHEN** MCP, AG-UI or Scalar is selected with its peer absent, incompatible or failing initialization
- **THEN** startup reports the correct selected requirement or original failure without requiring unrelated optional transports

### Requirement: Transport isolation preserves request protections

Moving inspection and selecting transports SHALL preserve authentication, origin/body limits, rate limits, middleware order, cancellation and exactly-once request logging. Existing jobs identity, authorization and operation-ID semantics SHALL remain on their application/provider boundary.

#### Scenario: Inspection is absent during jobs and RPC requests

- **WHEN** allowed and denied real HTTP requests reach jobs, client identity, realtime and RPC
- **THEN** the same authorization and request policies apply, successful operations retain their IDs, and no duplicate log or initialization side effect occurs

### Requirement: One wire protocol

The typed client SHALL call the same REST routes that the OpenAPI document describes, preserving
dates, large integers, files and streams, and the separate RPC endpoint SHALL be removed once nothing
calls it.

#### Scenario: Network trace

- **WHEN** a browser calls `api.orders.list()`
- **THEN** the request is `GET /orders`, as documented in OpenAPI

### Requirement: Client contract updates in development

In development, a frontend that uses the typed client SHALL pick up backend contract changes without
restarting its dev server.

#### Scenario: Backend adds an output field

- **WHEN** the backend adds an output field during development
- **THEN** the frontend's types and runtime client reflect it without a restart

### Requirement: Early responses keep the connection usable

When the server answers before the request body has been read (origin denial, body limit, unknown route, method not allowed, route-level authentication, not ready), it SHALL either consume the remaining body up to the configured body limit or close the connection, so that the next request on the same connection is parsed correctly. The development proxy SHALL NOT reuse an upstream connection whose request body was not fully sent.

#### Scenario: A rejected upload is followed by a valid request

- **WHEN** a client sends a cross-origin `POST` with a body, receives 403, and sends a valid request on the same connection
- **THEN** the second request receives its normal response with a request ID

#### Scenario: The unread body exceeds the limit

- **WHEN** the unread body is larger than the configured body limit
- **THEN** the response carries `Connection: close` and the connection is closed after the response

### Requirement: Started builds run in production mode

`relkit start` SHALL run the built server in production mode unless the operator sets the RelKit environment explicitly. Development-only behaviour (open inspection probes, API documentation, failure detail) SHALL NOT depend on the operator remembering to set `NODE_ENV`.

#### Scenario: Start without NODE_ENV

- **WHEN** a built application is started with `relkit start` and neither `RELKIT_ENV` nor `NODE_ENV` is set
- **THEN** the server reports production mode and the development-only endpoints are absent

### Requirement: The activation probe carries identity only

The core graph probe on the application listener SHALL return only the hashes and versions that activation needs. Functions, routes, source paths, permission names and environment variable names SHALL be available only through the authenticated development bridge.

#### Scenario: Unauthenticated graph request on the application port

- **WHEN** a caller without inspection credentials requests the core graph probe
- **THEN** the response contains hashes and versions and no source path, permission name or environment variable name

### Requirement: Internal failures stay out of the response

A 500 response SHALL carry a generic detail in every mode. The redacted cause SHALL be written to the error log and to the request's telemetry with the request ID and trace ID.

#### Scenario: A database driver error

- **WHEN** a handler fails with a provider error whose message contains a query and its parameters
- **THEN** the response detail is generic, and the error log has one record with the redacted cause, the request ID and the trace ID

### Requirement: Body limit applies to every route

The configured body limit SHALL be enforced on the bytes read, with or without a `Content-Length` header, for application routes and for mounted handlers such as Better Auth. An oversize body SHALL produce the same status in development and in production.

#### Scenario: Chunked oversize body on a mounted handler

- **WHEN** a body larger than the limit is sent without `Content-Length` to a mounted authentication route
- **THEN** the request is rejected with the oversize status and the handler does not receive the body

### Requirement: JSON bodies are decoded strictly

Coercion of strings to numbers and booleans SHALL apply only to values taken from the path, query, headers and cookies. A JSON body SHALL be validated as sent, and a body that is not a JSON object SHALL be rejected when the route maps body fields.

#### Scenario: Numeric string for an integer body field

- **WHEN** a JSON body carries `"3500"` for a field the contract declares as integer
- **THEN** the response is the validation error naming that field

#### Scenario: Non-object body

- **WHEN** a route that maps body fields receives `null`, an array or a string as its JSON body
- **THEN** the response is a validation error with an issue saying the body must be an object

### Requirement: Method semantics for HEAD and OPTIONS

A `HEAD` response SHALL carry the `Content-Length` of the corresponding `GET`. An `OPTIONS` request SHALL be treated as a cross-origin preflight only when it carries `Access-Control-Request-Method`; otherwise it SHALL answer with the allowed methods. The generated OpenAPI document SHALL state these two answers once in its description and SHALL NOT generate a `HEAD` or `OPTIONS` operation for a route that does not declare one.

#### Scenario: OPTIONS from the same origin without a requested method

- **WHEN** `OPTIONS` arrives with a same-origin `Origin` and no `Access-Control-Request-Method`
- **THEN** the response lists the allowed methods and is not an origin denial

#### Scenario: Document of an application with a GET route

- **WHEN** the OpenAPI document of an application with a `GET` route is generated
- **THEN** its description says that the route also answers `HEAD` and that `OPTIONS` answers 204 with `Allow`, and the path lists no `head` or `options` operation

### Requirement: Request identity on every response

Every response that RelKit's code writes from the application listener, including control-plane responses, proxy-generated responses and the development front's live update stream, SHALL carry `x-request-id`, and every Problem Details body SHALL carry that request ID next to the trace ID. Errors produced by the development proxy and by internal endpoints SHALL be Problem Details. An answer the runtime's HTTP server writes before RelKit's code sees the request SHALL be documented as a server-level answer, with the runtimes on which it carries no request ID.

#### Scenario: Unknown control-plane path in development

- **WHEN** a client requests an unknown path under the versioned internal prefix
- **THEN** the response is Problem Details with `x-request-id`

#### Scenario: Live update stream in development

- **WHEN** a client opens the client contract's live update stream on the development port
- **THEN** the response carries `x-request-id`, and a second stream carries a different value

#### Scenario: Header fields too large on Node

- **WHEN** a request whose headers exceed the server's limit reaches a Node listener
- **THEN** the answer is 431 with `x-request-id` and `Connection: close`

#### Scenario: Header fields too large on Bun

- **WHEN** a request whose headers exceed the server's limit reaches a Bun listener
- **THEN** the runtime answers 431 before RelKit's code runs, and the documentation names this answer as one without a request ID on Bun

### Requirement: Safe default response headers

JSON and Problem Details responses from application routes SHALL carry `X-Content-Type-Options: nosniff` and `Cache-Control: no-store` unless the route declares its own caching.

#### Scenario: Authenticated list response

- **WHEN** an authenticated route returns JSON without a declared cache policy
- **THEN** the response carries both headers

### Requirement: Contract lists the statuses the server sends

The generated OpenAPI document SHALL declare, for each operation, the authentication, authorization, validation, oversize and internal-error responses the runtime can send for it. A status the HTTP server sends before a route is chosen, such as 431, SHALL be stated in the document's description and SHALL NOT be listed on each operation.

#### Scenario: Protected route with input

- **WHEN** an operation has an access rule and a request body
- **THEN** its responses include 401, 403, the validation status, the oversize status and 500

#### Scenario: Request header fields too large

- **WHEN** the OpenAPI document is generated
- **THEN** its description says that 431 is answered before a route is chosen, and no operation lists 431

### Requirement: Realtime precondition failures keep their status

A realtime subscription whose identity precondition fails SHALL answer with the declared conflict status before any stream is opened.

#### Scenario: Stale identity scope

- **WHEN** a subscription request carries an identity scope that does not match the session
- **THEN** the response status is 409 with the precondition code

### Requirement: Authentication operations declare the format Better Auth sends

Errors from a mounted Better Auth service SHALL keep Better Auth's own JSON format. The served OpenAPI document SHALL declare that format for the service's operations through one shared schema, SHALL list Problem Details beside it for a status RelKit answers before Better Auth runs, and SHALL say in its description that these operations do not answer errors as Problem Details.

#### Scenario: Error response of an authentication operation

- **WHEN** the served document describes a 4xx or 5xx JSON response of a Better Auth operation
- **THEN** the response refers to a schema with a required `message` and optional `code` and `issues`

#### Scenario: A real error validates against the declaration

- **WHEN** a Better Auth endpoint answers a failed sign-in, an unknown organization or a missing field
- **THEN** the body validates against the schema declared for that status

#### Scenario: Cross-origin request to a state-changing authentication operation

- **WHEN** the served document describes the 403 of a `POST` authentication operation
- **THEN** it lists `application/json` for Better Auth's refusal and `application/problem+json` for the transport policy's refusal

### Requirement: The served document lists only authentication operations the service serves

The served OpenAPI document SHALL list a Better Auth operation only when the configured service routes it and can answer it with a status other than 405. An operation the service serves SHALL be listed whether or not the application calls it.

#### Scenario: Session refresh by POST is off

- **WHEN** the Better Auth configuration does not enable `session.deferSessionRefresh`
- **THEN** the served document lists `GET` but not `POST` for the session endpoint

#### Scenario: Every documented operation is routed

- **WHEN** each Better Auth operation of the document is sent to the service once
- **THEN** none is answered by the router's not-found response

#### Scenario: A plugin is not enabled

- **WHEN** the Better Auth configuration has no organization plugin
- **THEN** the served document lists no organization operation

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

### Requirement: A service's middleware runs only where a file mounts it

Middleware a service owns SHALL run only where a middleware file mounts it by name with
`defineMiddleware(path, "<service>.<word>")`, under the existing path grammar, order and route
relationships. Middleware of an import SHALL run with the import's names, variables and props.

#### Scenario: Analytics on every route

- **WHEN** the import `analytics` has the middleware `track` and
  `src/routes/middleware/analytics-track.middleware.ts` has `defineMiddleware("*", "analytics.track")`
- **THEN** it runs for every route, and its call to `posthog.capture` reaches the import's `capture`

#### Scenario: Not mounted

- **WHEN** no middleware file names `analytics.track`
- **THEN** it runs for no request and `relkit check` reports nothing about it

#### Scenario: Mounted twice

- **WHEN** two middleware files mount `analytics.track` at `/api/*` and at `*`
- **THEN** each mount is ordinary middleware with its own ID and a request to `/api/orders` runs it
  twice

### Requirement: An import is served by the application's route files

An imported service SHALL be served over HTTP only by route files of the application that name its
functions. They SHALL be ordinary routes: named from their path, listed in the OpenAPI document and
the Inspector, matched by path-scoped middleware and covered by the existing route collision check.

#### Scenario: A webhook route

- **WHEN** `src/routes/payments/webhook/route.ts` has `defineRoutes({ POST: "payments.handleWebhook" })`
- **THEN** the server answers `POST /payments/webhook` with the import's function

#### Scenario: Nothing names the import

- **WHEN** no route file names a function of `payments`
- **THEN** the server answers no request with it

### Requirement: Paged queries are cached by their input

`useInfiniteRoute` SHALL key its cache by the route and by the input of the first page, so two lists of one
route with different inputs do not share an entry.

#### Scenario: Two filters of one route

- **WHEN** a page shows the list of all rows and the list of unread rows of one route
- **THEN** each shows its own rows

### Requirement: The error log of a failed request names what failed

Every failure that ends a request in a generic 500 SHALL write exactly one error log record that
names the function that failed, also when another function called it, or the route or middleware when no function is involved, and carries the request ID of the
response. In production the record SHALL carry no message, stack or file name. In development the record SHALL name the function's
file; when a handler throws, the file and line of the throw; when output validation fails, each
field by path with the type expected and the kind of value received. A received value and the
validation library's own message SHALL NOT be logged. A request's error records SHALL be written
before the record that reports its status, and records of parallel requests SHALL stay paired with
their own request. The response body SHALL stay
as the "Internal failures stay out of the response" requirement defines it.

#### Scenario: Output validation fails

- **WHEN** a function returns an object without a field its output schema requires
- **THEN** the error log names the function, its file and the missing field with the expected type, and the response body is the generic 500

#### Scenario: A handler throws

- **WHEN** a handler throws a `TypeError` during a request in development
- **THEN** the error log names the function and the file and line of the throw, and is printed before the line that reports the 500 response

#### Scenario: An undeclared error

- **WHEN** a handler fails with an error the function does not declare
- **THEN** one error record with the function and the request ID is written, where none was before

#### Scenario: A value that fails validation

- **WHEN** output validation fails on a field that holds a customer's email address
- **THEN** the log names the field and says a string was received, and the address appears nowhere

#### Scenario: A middleware fails

- **WHEN** a middleware throws before any function runs
- **THEN** one error record names the middleware and the request ID

#### Scenario: A function called by another one fails

- **WHEN** a function calls a second one, whose output schema refuses its return value
- **THEN** the error record names the second function and its file

### Requirement: Failed background work is recorded

A job attempt and an event delivery that fail SHALL each write exactly one error log record, whichever
service runs them and also when that service tries again. The record SHALL name the task or function,
the job and run or the event, and the attempt. In development it SHALL say what was thrown and name the
file; in production it SHALL carry no message, stack or file name. Work that was cancelled, and a task
that only waits, SHALL write none. Each worker that keeps failing for the same reason SHALL
report that reason once until it works again.

#### Scenario: A job attempt fails

- **WHEN** a task throws on its first attempt in development
- **THEN** one error record names the task, its file, the run and attempt 1, and says what was thrown

#### Scenario: An event handler fails in production

- **WHEN** a function that reacts to an event throws an error that quotes a customer's email address
- **THEN** one error record names the function and the event, and the address appears nowhere

#### Scenario: The database goes down

- **WHEN** the jobs database refuses connections for a minute while the server runs
- **THEN** each worker writes one record for that outage, and it names the address that refused
