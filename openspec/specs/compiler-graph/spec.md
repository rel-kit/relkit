## Purpose

Defines how application descriptors become deterministic diagnostics, a canonical graph, executable references, generated contracts, and compatibility information.

## Requirements

### Requirement: Non-executing candidate discovery

The compiler SHALL use source analysis to identify candidate descriptor modules without executing application code, then SHALL evaluate only candidates in a controlled child process with a fixed root, timeout, captured output, source maps, generation identity, and restricted side effects.

#### Scenario: Ordinary helper file is scanned

- **WHEN** a source file contains no descriptor candidate indicators
- **THEN** the prefilter excludes it without executing the module

#### Scenario: Candidate leaves a side effect

- **WHEN** descriptor evaluation opens a listener, leaves a timer, writes outside allowed output, spawns a process, prints directly, or performs a disallowed network request that the POC detector supports
- **THEN** evaluation reports a structured diagnostic and does not corrupt the evaluator protocol

### Requirement: Ordered semantic validation

Compilation SHALL normalize and validate descriptor fields, inferred and explicit identities, schemas, references, mappings, selectors, policies, provider profiles, service membership, collisions, and executable handlers before emitting activatable outputs; dynamic function-call cycles SHALL remain subject to runtime invocation-chain enforcement.

#### Scenario: Semantic error exists

- **WHEN** compilation finds an inferred or explicit ID collision, missing target, route collision, incompatible mapping/target, invalid cron/retry policy, empty selector, unknown profile, duplicate service ownership, or missing handler
- **THEN** it exits non-zero with stable diagnostic codes and emits no activatable manifest

#### Scenario: Convention warning exists

- **WHEN** compilation finds only convention warnings
- **THEN** it emits the graph and manifest and exits successfully

### Requirement: Structured portable diagnostics

Compiler diagnostics SHALL include stable code, severity, message, optional project-relative location and descriptor ID, related locations, suggestion, and documentation path, and SHALL be available to terminal, JSON consumers, the inspector, the compiler API, and supported CI annotation adapters. A diagnostic of a rule that compares two values SHALL also carry the value found and the value expected as data, apart from its message, and a diagnostic that wraps another failure SHALL carry it as a cause. These fields SHALL survive a cached check and the development check worker.

#### Scenario: Duplicate ID is reported

- **WHEN** two distinct descriptors use the same stable ID within a namespace that requires uniqueness
- **THEN** `RELKIT_DUPLICATE_ID` identifies both project-relative source locations

#### Scenario: An ID outside its service

- **WHEN** a function ID does not start with the ID of its service
- **THEN** `RELKIT_ID_INVALID` carries the ID found and the prefix expected as separate fields in `relkit check --json`

#### Scenario: A cached check

- **WHEN** `relkit check` reports the same finding from its cache
- **THEN** the found and expected values are present as on the first run

### Requirement: Canonical deterministic graph

The compiler SHALL produce byte-identical canonical graph JSON and graph hashes regardless of absolute repository path, file enumeration or evaluation order, object insertion order, path separator, wall-clock time, process ID, or random source.

#### Scenario: Equivalent projects compile in different roots

- **WHEN** the same fixture is compiled from two absolute directories with shuffled input order and different process/time values
- **THEN** graph, OpenAPI, generated client, and hash bytes are identical

### Requirement: Complete serializable application model

The graph SHALL retain all existing application/domain/function/trigger/event/resource/agent/provider relationships and additionally represent tasks, task-target jobs, names versus durable IDs, implicit/default bindings, semantic/build versions, supported policy, schedule, exposure, and declared/observed triggering relationships. Equal task and job durable IDs SHALL have distinct graph identities. No closures, resolved environment, credentials, live clients or accepted run payloads SHALL enter the graph.

#### Scenario: Graph is inspected as JSON

- **WHEN** a full fixture graph is recursively inspected
- **THEN** every required provider binding and relationship is present, all content is JSON-safe, and no resolved environment or credential value appears

#### Scenario: Bucket profile is reused

- **WHEN** normalization finds multiple bucket descriptors linked to one profile
- **THEN** compilation emits a deterministic error before graph activation

### Requirement: Generic trigger compilation

Routes and event listeners SHALL remain distinct authoring and inspector concepts but SHALL compile to generic trigger nodes targeting authored or generated function IDs; file-derived HTTP variants and event selector patterns SHALL expand at compile time into sorted deterministic registrations.

#### Scenario: Pattern selector matches events

- **WHEN** `events.match("orders.*")` is compiled against known event descriptors
- **THEN** the graph stores the deterministic expansion and compatibility diffing can detect later expansion

#### Scenario: Pattern matches no known event

- **WHEN** a syntactically valid event pattern expands to no known event/version pair
- **THEN** compilation emits the `RELKIT_EVENT_SELECTOR_EMPTY` no-match warning and still distinguishes that warning from an invalid explicitly empty selector

#### Scenario: File route expands

- **WHEN** a required or optional catch-all route is compiled
- **THEN** its graph trigger retains one logical ID and deterministic runtime/OpenAPI variants derived from the source path

### Requirement: Middleware relationships are deterministic

The compiler SHALL sort middleware by canonical ID and classify every known route relationship as `always`, `conditional`, or absent using the supported middleware path grammar.

#### Scenario: Discovery order changes

- **WHEN** equivalent middleware modules are enumerated or evaluated in a different order
- **THEN** graph bytes, manifest registration order, route relationships, and graph hash remain identical

### Requirement: Deterministic generated artifacts

Compilation SHALL retain existing application.graph.json, runtime.manifest.ts, diagnostics, HTTP/client/event registry and requested deployment artifacts and add the versioned jobs.manifest.json in .relkit/generated, task/job executable references, generated jobs client registry and native worker entries. Outputs SHALL use deterministic bytes, normalized paths, version/hash validation and atomic content-aware writes; jobs and their bindings SHALL activate in the same verified cohort.

#### Scenario: Unchanged source is recompiled

- **WHEN** generated content is byte-identical to existing output
- **THEN** the compiler leaves file contents and modification state unchanged

#### Scenario: Registry content changes

- **WHEN** the known event set changes
- **THEN** only changed generated artifacts are atomically replaced and no partial registry is observable

#### Scenario: Invalid source follows a valid compile

- **WHEN** compilation fails after a valid generated artifact set exists
- **THEN** diagnostics update while the last valid graph and activatable artifacts remain unchanged

### Requirement: Incremental compilation preserves full-build truth

Watch-mode compilation SHALL invalidate only affected discovery, descriptor, graph, and generated-output dependencies while producing the same diagnostics, canonical bytes, hash, and activatable outputs as a clean full compilation of the same source state. Dependency tracking SHALL include layout evidence, service moves, boundary additions/deletions, imported ordinary helpers, Platform configuration fragments, environment contracts, and relevant project module-resolution settings. Cache compatibility SHALL include the layout interpretation needed to prevent reuse under obsolete ownership rules.

#### Scenario: One descriptor changes during watch mode

- **WHEN** an affected descriptor and its dependants are incrementally recompiled
- **THEN** the result is byte-identical to an immediate clean full compile, unaffected generated files are not rewritten, and stale candidates cannot reuse invalid cached output

#### Scenario: Layout or an imported support module changes

- **WHEN** a service moves, a boundary appears or disappears, or an imported helper, configuration fragment, environment contract, or alias definition changes
- **THEN** the affected caches and prepared snapshots are invalidated and incremental results agree with a clean compile of that final state

### Requirement: Pure deterministic registration planning

The planner SHALL convert the graph into a deterministic registration plan for functions, HTTP triggers, queues, schedules, event triggers, buckets, cache, tools, and agents without constructing provider clients or mutating the graph.

#### Scenario: Same graph is planned twice

- **WHEN** an identical canonical graph is supplied twice
- **THEN** the registration plans are deeply equal and no runtime resource has been acquired

### Requirement: Compatibility diff classification

Graph diffing SHALL report additions, removals, and contract changes across routes, functions/errors, events/selectors, jobs, buckets/cache, tools, agents, and provider profiles as informational, compatible, potentially breaking, or breaking.

#### Scenario: Stable source move is compared

- **WHEN** only a descriptor source path changes while its stable ID and contract stay the same
- **THEN** the diff does not classify the logical capability or deployment identity as breaking

#### Scenario: Function output contract breaks

- **WHEN** a required output field is removed or made incompatible
- **THEN** graph diff classifies the change as breaking and identifies the function ID

### Requirement: Observed edges remain separate

The canonical graph SHALL contain declared managed-resource and structural relationships, while runtime-observed function calls and managed operations SHALL be recorded separately and SHALL NOT mutate the canonical graph or its hash.

#### Scenario: Function uses a declared cache

- **WHEN** a running function accesses its cache client
- **THEN** the inspector can show both the declared edge and a separately recorded observed edge without changing the graph hash

#### Scenario: Function invokes another function

- **WHEN** a running function calls another descriptor through `invoke`
- **THEN** the inspector can show an observed `calls-function` edge even though no declared function edge was required

### Requirement: Deterministic route-file discovery and lowering

The compiler SHALL derive route methods and paths from named exports in `src/routes/**/route.ts`, normalize static/dynamic/catch-all segments, infer missing contracts from projectable target schemas, and lower optional catch-alls into deterministic runtime variants without changing the authored route ID.

#### Scenario: Optional catch-all route compiles

- **WHEN** `src/routes/docs/[[...parts]]/route.ts` exports `GET`
- **THEN** one logical route produces `/docs` and `/docs/:parts{.+}` runtime variants with one stable client operation

#### Scenario: Route variants collide

- **WHEN** two authored routes normalize to the same method and runtime path variant
- **THEN** compilation emits `RELKIT_ROUTE_COLLISION` with both source locations and emits no activatable manifest

### Requirement: Generated typed event registry

Compilation SHALL generate a deterministic TypeScript declaration mapping discovered event IDs to input, version, and descriptor types before project type checking, and SHALL use the same registry to validate `publishes` and event-function event names.

#### Scenario: Event is added

- **WHEN** a new event descriptor is discovered by `relkit dev`, `relkit check`, or project creation
- **THEN** the registry is atomically refreshed and editor/type-checking consumers can autocomplete its ID

#### Scenario: Event is removed

- **WHEN** a publisher or event function still names a removed event
- **THEN** stale generated declarations cannot make compilation succeed and an unknown-event diagnostic is emitted

### Requirement: Inferred identities are bound into executable output

The generated manifest SHALL bind every inferred identity to its original executable descriptor so registry lookup, nested `invoke`, schemas, errors, middleware, logging, and traces use the resolved ID rather than an authoring placeholder.

#### Scenario: Inferred function invokes inferred function

- **WHEN** two ID-less source functions are compiled and one invokes the other
- **THEN** the active registry resolves both canonical IDs and records the correct caller and callee

### Requirement: Services compile as structural graph nodes

The compiler SHALL emit each service as a graph node with ordered member and middleware relationships and SHALL emit executable service policy in the hash-matched manifest without duplicating member handlers.

#### Scenario: Service is compiled

- **WHEN** an exported service contains three functions and two middleware entries
- **THEN** the graph contains one service node, three membership relationships in deterministic member order, and two ordered middleware references, while the manifest reuses the three original handlers

#### Scenario: Function belongs to two services

- **WHEN** the same function descriptor is declared as a member of two services
- **THEN** compilation rejects ambiguous service ownership and identifies both declarations

### Requirement: Domain ownership and exposure are canonical graph data

Every domain-owned graph node SHALL carry its domain ID, functions/events/errors SHALL declare public or internal exposure, and service nodes SHALL contain serializable public membership and optional database or Better Auth capability metadata.

#### Scenario: Graph is serialized

- **WHEN** a compiled application graph is encoded as JSON
- **THEN** it contains no live clients, handlers, callbacks, credentials, ORM sessions or entity instances, or filesystem-root-dependent identities

### Requirement: Domain relationships use explicit graph edges

The graph SHALL represent public function/event exposure, service dependencies, auth mounts, and function-declared errors using versioned deterministic edges while preserving runtime-observed invocation edges separately.

#### Scenario: Domain imports another service

- **WHEN** one or more files in `billing` import `orders/service.ts`
- **THEN** the graph contains one deterministic `billing` to `orders` service dependency edge without inventing exact function-call edges

### Requirement: Errors are first-class graph nodes

Declared errors SHALL be deduplicated as graph nodes with safe schema, HTTP, retry, source, domain, and exposure metadata and SHALL remain projected into function contracts for HTTP and client generation.

#### Scenario: Error is shared

- **WHEN** several functions declare the same error descriptor
- **THEN** the graph contains one error node and one declaration edge from each function

### Requirement: Event functions lower to authored functions and exact triggers

The compiler SHALL emit one authored function node marked `event-only` and one deterministic `relkit.event.<function-id>.trigger` node for each event function, with one target edge and one exact listener edge, without a hidden generated function or duplicate consumer edge.

#### Scenario: Event function compiles

- **WHEN** a valid event function names a known event
- **THEN** its function input matches the event schema, its output is void, and its trigger stores the exact event ID/version and normalized delivery configuration

### Requirement: Event-only and publication diagnostics are source located

Compilation SHALL diagnose unknown consumer events, unknown or duplicate publications, forbidden event-function fields/results/targets, non-event invocation paths, and generated-trigger identity collisions with the authored ID, invalid target, source location, and correction.

#### Scenario: Route targets an event function

- **WHEN** a route references an event-only function
- **THEN** compilation emits a source-located error and no activatable manifest

### Requirement: Generated activation cohort is complete and deterministic

Compilation SHALL emit graph v8, manifest v8, runtime-integration plan v1, and non-secret activation metadata whose individual hashes form one composite activation fingerprint. It SHALL NOT emit a local-service plan or a deployment plan.

#### Scenario: Equivalent projects compile in different roots

- **WHEN** input order, absolute root, process identity, and time differ while authored topology is equivalent
- **THEN** graph, manifest, plan bytes, static import order, individual hashes, and activation fingerprint remain identical

#### Scenario: Previous artifact is activated

- **WHEN** runtime receives graph v7, manifest v7, or a missing required v1 plan
- **THEN** activation fails with a precise rebuild or regeneration diagnostic

#### Scenario: A build with a removed plan is activated

- **WHEN** runtime receives a build that carries a local-service plan or a deployment plan
- **THEN** activation fails with a precise rebuild diagnostic

### Requirement: Runtime integrations are statically planned

The compiler SHALL derive selected integration IDs and package exports from branded descriptors, emit deterministic static runtime references only for graph-required integrations, and reject application-authored import paths, duplicate registrations, package-root escapes, and protocol mismatches.

#### Scenario: Application contains a runtime import path

- **WHEN** an authored descriptor attempts to select an implementation by arbitrary module path
- **THEN** compilation fails before generating executable output

#### Scenario: One package offers several capabilities

- **WHEN** compilation selects only one advertised capability
- **THEN** the deterministic plan contains that capability's phase requirements and runtime references, not unrelated registrations or SDK imports

### Requirement: Task discovery and binding are deterministic

Compilation SHALL discover task source/export identity and nested service members without executing handlers, deduplicate descriptor re-exports, validate task/job/name/reference/schema ownership, and resolve exactly one implicit or designated direct binding. New tasks SHALL not become generated function targets. Public/private name collisions, wrong-task selectors, missing versions, missing services and unsupported policies SHALL fail before activation.

#### Scenario: Equal durable IDs

- **WHEN** one task and its job both use orders.export
- **THEN** both compile without collision and graph lookup distinguishes them without changing either durable ID

#### Scenario: Schema indexes have equal durable IDs

- **WHEN** a function, task and job share a permitted durable ID but have different caller/canonical schema contracts
- **THEN** all schema projections and hashes remain attached to their correct executable, including after evaluator serialization and reordered discovery

#### Scenario: Nested schema transforms are compiled

- **WHEN** transforms/refinements occur inside object, array, union or optional/default schemas
- **THEN** faithful caller/canonical projections and validators survive compilation, or a source diagnostic rejects an unsupported projection without executing defaults to guess its shape

#### Scenario: Alias order changes

- **WHEN** identical descriptors are exported through different discovery orders
- **THEN** the canonical name-to-ID mapping and manifest hashes are unchanged

#### Scenario: Invalid candidate follows working build

- **WHEN** new task source fails validation
- **THEN** diagnostics update and the complete last-known-good jobs/HTTP cohort remains active

#### Scenario: Task lifecycle hooks are inspected

- **WHEN** a task declares onStart, onSuccess and onFailure
- **THEN** its graph contains task-owned start/success/failure hook nodes and uses-hook edges with distinct stable graph IDs, without changing existing function/tool before/after hooks

### Requirement: Build and public fingerprints preserve compatibility

Worker executable code/dependencies/schema/adapter semantics SHALL determine immutable build identity independently of task semantic version and job API name. Name-only change with pinned ID SHALL affect public contract identity without replacing native durable identity. Wait/schema changes under the same semantic version SHALL be diagnosed where detectable; existing accepted work SHALL remain pinned regardless of current source.

#### Scenario: No-op compilation

- **WHEN** configuration and executable content are unchanged
- **THEN** build IDs, native registrations and schedule ownership remain unchanged

#### Scenario: First explicit binding replaces implicit job

- **WHEN** a task gains its first explicit job
- **THEN** only the explicit binding receives new submissions and historical implicit locators remain routable

### Requirement: Replay diagnostics are advisory and actionable

Compilation SHALL warn about statically identifiable unstable wait keys/order and potentially repeated external work before durable waits, naming the source and replay-safe remediation. Advisory analysis SHALL not claim to prove idempotency or reject arbitrary business code solely on that heuristic; detectable incompatible wait/schema changes SHALL retain their existing hard compatibility diagnostics.

#### Scenario: Unstable key is statically visible

- **WHEN** a durable task derives a wait key from current time or randomness
- **THEN** it receives an actionable replay warning, while an accepted-input-derived stable key has no such warning

### Requirement: Compiler operations are lazy and composable

The compiler SHALL expose composable operations whose construction does not perform source access, validation, mutation, process acquisition, or publication. Each execution SHALL allocate its own compilation-owned mutable state. Native dependencies SHALL be replaceable by caller-supplied implementations at the operations that use them. Synchronous and Promise compatibility APIs SHALL preserve supported return values, ordered diagnostics, thrown or rejected errors, canonical bytes, hashes, and activation decisions.

#### Scenario: A compilation is constructed and executed twice

- **WHEN** a caller constructs a compilation operation without executing it and later executes that same operation twice
- **THEN** construction performs no compiler work and the executions produce equivalent results using separate mutable indexes and diagnostics

#### Scenario: Native dependencies are replaced

- **WHEN** a caller supplies deterministic package or source readers to an operation that requires those readers
- **THEN** the operation uses those implementations without performing hidden native reads for that dependency

#### Scenario: A compatibility adapter is used

- **WHEN** the same supported input is evaluated through a composable operation and its existing synchronous or Promise adapter
- **THEN** successful results and generated bytes agree and the adapter retains its documented legacy failure shape after owned cleanup finishes

### Requirement: Compiler boundary rejection is distinguishable from defects

The compiler SHALL validate untrusted package metadata and persisted or evaluator records before treating them as domain records. Independently callable validation operations SHALL expose expected rejection through a typed failure channel and SHALL preserve unexpected defects and interruption. The normalization orchestration boundary SHALL retain its established pass-exception diagnostic conversion and ordered continuation policy while propagating observer defects and interruption.

#### Scenario: Parsed package JSON has an invalid root shape

- **WHEN** a package manifest contains valid JSON whose root is null, an array, or a primitive
- **THEN** the package metadata boundary rejects it with a contextual typed failure before domain code reads record properties

#### Scenario: A validation operation runs independently

- **WHEN** a caller runs route, integration package, runtime plan, or artifact validation with unsupported metadata
- **THEN** the operation exposes the expected validation rejection through its typed failure channel without requiring an enclosing workflow to reinterpret a defect

#### Scenario: An injected reader contains a programming defect

- **WHEN** a dependency implementation produces an unexpected defect outside the documented normalization recovery boundary
- **THEN** the original defect remains observable rather than becoming a validation diagnostic or an unavailable record

#### Scenario: A normalization pass encounters a recoverable exception

- **WHEN** an existing recoverable pass exception occurs during ordered normalization
- **THEN** normalization records the existing stable failure diagnostic, continues the documented later passes, and suppresses activatable outputs

#### Scenario: Normalization is interrupted or its observer throws

- **WHEN** the compilation fiber is interrupted or a pass observer throws an unexpected exception
- **THEN** cancellation or the original observer defect propagates without being converted into a recoverable pass diagnostic

### Requirement: Compiler native resources have explicit execution ownership

Compiler operations SHALL own acquired evaluator children, output readers, detector hooks, and temporary artifact handles for their documented execution lifetime. Success, expected failure, defects, and interruption SHALL finalize acquired resources before the operation settles. Cancellation SHALL reach supported native reads; each atomic publication SHALL finish its owned publication and cleanup before interruption completes, without deleting a temporary file it did not acquire.

#### Scenario: Evaluator work is interrupted

- **WHEN** cancellation occurs while evaluator input or output is pending
- **THEN** the owned readers are cancelled and the child is terminated and reaped before the operation settles

#### Scenario: Detector acquisition fails partway through

- **WHEN** a native hook fails to install after earlier hooks have been installed
- **THEN** every acquired hook is restored and cleanup failures remain observable after the remaining restoration attempts

#### Scenario: An atomic artifact write is interrupted

- **WHEN** cancellation arrives after the operation has exclusively acquired its temporary file
- **THEN** owned publication and cleanup finish before interruption completes and no acquired temporary file is stranded

#### Scenario: Exclusive temporary file acquisition fails

- **WHEN** another writer owns the proposed temporary path
- **THEN** the failed operation reports the acquisition failure and leaves that writer's file intact

### Requirement: Layout interpretation is consistent and path safe

Compiler outputs and downstream tooling SHALL agree on the application root, selected layout, service owner, public boundary, layer, and service-relative source path. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Interpretation SHALL be deterministic for supported separators, absolute/project-relative inputs, trailing separators, and enumeration order. Traversal outside the application source roots, ambiguous case-colliding service roots, and symbolic-link aliases that duplicate service ownership or bypass a layer boundary SHALL be rejected with source-located diagnostics. Ordinary helper files SHALL not be independently evaluated as descriptors. Naming/category convention warnings SHALL remain distinct from fatal structural or semantic errors.

#### Scenario: Portable path forms are supplied

- **WHEN** equivalent supported path forms identify the same application source
- **THEN** ownership and logical identities agree and all exposed locations are normalized project-relative paths

#### Scenario: Path alias escapes or duplicates ownership

- **WHEN** traversal, a case collision, or a symbolic link would escape a source root or assign the same source to multiple services
- **THEN** compilation rejects the ambiguity before emitting activatable output and does not silently omit boundary validation

#### Scenario: Only a convention differs

- **WHEN** a supported descriptor uses a nonrecommended filename or category folder without violating a semantic rule
- **THEN** its convention diagnostic remains nonfatal and ordinary helper folders introduce no registration mechanism

### Requirement: Boundary analysis resolves supported source dependencies

Boundary validation SHALL apply project TypeScript module-resolution settings, including inherited configuration and aliases, to static imports, type-only imports, re-exports, and string-literal dynamic imports. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Supported `.js` specifiers targeting TypeScript sources SHALL retain resolution. Each traversed application dependency SHALL retain its true owner across helper and re-export chains. Unresolved or computed dynamic imports SHALL receive an explicit analysis-limit diagnostic rather than being represented as verified boundary-safe dependencies.

#### Scenario: Alias or literal dynamic import targets internals

- **WHEN** a project alias, `.js` specifier, re-export, or literal dynamic import resolves across a forbidden application boundary
- **THEN** the same boundary error is reported as for the equivalent direct relative import

#### Scenario: Dynamic target cannot be resolved

- **WHEN** a dynamic import target depends on runtime computation or cannot be resolved statically
- **THEN** diagnostics identify the source and the unverified boundary with a recommendation to use a resolvable literal or explicit service boundary

### Requirement: Platform configuration fragments retain explicit composition

The configuration loader SHALL support explicitly imported modules under `src/platform/config/` and environment contracts under `src/platform/` without automatically discovering configuration fragments or adding provider registration APIs. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Loading configuration and discovering descriptors SHALL NOT acquire database clients, construct live auth instances, call model providers, or provision resources. Application environment contracts, provider binding references, dotenv loading, and CLI environment selection SHALL retain their existing separate meanings, including reserved `RELKIT_ENV` behavior.

#### Scenario: Explicit provider fragment is imported

- **WHEN** `relkit.config.ts` imports Platform server, Inspector, telemetry, deployment, or provider configuration fragments
- **THEN** compilation uses the composed declarations and records their dependencies without activating providers or changing public configuration shapes

#### Scenario: Unimported fragment or environment example exists

- **WHEN** an unimported Platform fragment or `.env.staging.example` is present and a CLI environment is selected
- **THEN** its presence alone neither registers configuration nor loads that example file as runtime environment

### Requirement: Requirement discovery precedes avoidable configuration evaluation

The compiler SHALL reuse declaration/import analysis to discover selected dependency requirements from explicit configuration, descriptors and integration declarations. It SHALL diagnose statically identifiable missing integration imports before eager evaluation where possible, without executing arbitrary configuration to enumerate hypothetical packages or introducing another full source parser.

#### Scenario: Configuration imports a missing integration

- **WHEN** an explicit configuration import can be resolved statically to an absent selected integration
- **THEN** the diagnostic identifies the source and required installation before avoidable configuration evaluation

#### Scenario: Dynamic configuration cannot be fully analyzed

- **WHEN** selection cannot be safely determined statically
- **THEN** normal controlled evaluation and its original failures remain visible without falsely certifying hypothetical requirements or silently installing packages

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

### Requirement: Third-party schema projection

The compiler SHALL project third-party Standard Schema contracts in the input and output directions
the graph needs, canonicalize the projected JSON, and include each schema library's version in the
build fingerprint.

#### Scenario: Validator upgrade

- **WHEN** the installed Zod version changes
- **THEN** the build fingerprint changes and the next check projects the affected schemas again

#### Scenario: Stable projection

- **WHEN** the same schemas are compiled twice with the same library versions
- **THEN** the projected JSON and the graph hash are identical

### Requirement: Entities, views and databases are graph nodes

The graph SHALL contain a node for each database service, entity and view, with edges from a function to each
database it declares, from an entity to its database, and from a view to the entities it reads. A database
node SHALL carry the driver and the name of its `database` entry, and no connection value.

#### Scenario: A function declares a database

- **WHEN** a function declares `dependencies: { databases: { main } }`
- **THEN** the graph has an edge from the function to the `main` database node

#### Scenario: An entity is registered

- **WHEN** a database service registers `users: User`
- **THEN** the graph has a `User` entity node with its field names, relations and extension method names, and
  an edge to that database

### Requirement: Email and PDF descriptors are discovered by call and suffix

The compiler SHALL discover an email by its `defineEmail` call in a file with the suffix `.email.ts`, under
the category `emails`, and a PDF by its `definePdf` call in a file with the suffix `.pdf.ts`, under the
category `pdfs`. Each SHALL be a graph node with its id, service, source location, input schema, examples and
resolved template path, and each `dependencies.emails` or `dependencies.pdfs` declaration SHALL be a graph
edge. Discovery SHALL NOT execute a template.

#### Scenario: A receipt email is discovered

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` default-exports a `defineEmail` call
- **THEN** the graph has an email node `orders.receipt` owned by the `orders` service

#### Scenario: A function depends on a PDF

- **WHEN** a function declares `dependencies: { pdfs: { invoice } }`
- **THEN** the graph has an edge from the function to the PDF node

#### Scenario: A descriptor in a file without the suffix

- **WHEN** a `defineEmail` call is the default export of `emails/order-receipt.ts`
- **THEN** `relkit check` reports the convention warning that names the expected `.email.ts` suffix

### Requirement: Template names resolve in the application's templates folder

On `relkit dev`, `relkit check` and `relkit build`, the compiler SHALL resolve the template of
`emails/<name>.email.ts` to `src/templates/emails/<template ?? name>.tsx` and the template of
`pdfs/<name>.pdf.ts` to `src/templates/pdfs/<template ?? name>.tsx`, in the grouped and in the flat layout.
Only a file directly in one of the two folders SHALL be a template. The compiler SHALL NOT look in a
subfolder of them, in a service, in `src/platform` or anywhere else.

#### Scenario: A template is resolved by file name

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` has no `template`
- **THEN** its template is `src/templates/emails/order-receipt.tsx`

#### Scenario: A template is resolved by its option

- **WHEN** `src/services/orders/emails/order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** its template is `src/templates/emails/order-receipt.tsx`

#### Scenario: A flat-layout application

- **WHEN** `src/orders/emails/order-receipt.email.ts` belongs to the service at `src/orders/service.ts`
- **THEN** its template is `src/templates/emails/order-receipt.tsx`

#### Scenario: Two services use one name

- **WHEN** `orders` and `billing` each have `pdfs/invoice.pdf.ts` and neither sets `template`
- **THEN** both resolve to `src/templates/pdfs/invoice.tsx`, and each is checked against that template

### Requirement: A missing template is a coded error

A template file that does not exist at the resolved path SHALL be a coded error that names the descriptor and
the expected path: `RELKIT_EMAIL_TEMPLATE_MISSING` for an email and `RELKIT_PDF_TEMPLATE_MISSING` for a PDF.

#### Scenario: A template is missing

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` has no `template` and
  `src/templates/emails/order-receipt.tsx` does not exist
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING` and names that path

#### Scenario: No fallback to the platform folder

- **WHEN** `src/platform/templates/order-receipt.tsx` exists and `src/templates/emails/` has no file of that
  name
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING`

#### Scenario: A file in a subfolder is not a template

- **WHEN** the only `order-receipt.tsx` is at `src/templates/emails/components/order-receipt.tsx`
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING` and names
  `src/templates/emails/order-receipt.tsx`

#### Scenario: A template inside a service is not found

- **WHEN** the only `order-receipt.tsx` is at `src/services/orders/templates/emails/order-receipt.tsx`
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING` and names
  `src/templates/emails/order-receipt.tsx`

#### Scenario: A PDF template is missing

- **WHEN** `src/services/orders/pdfs/invoice.pdf.ts` has no matching `src/templates/pdfs/invoice.tsx`
- **THEN** `relkit check` fails with `RELKIT_PDF_TEMPLATE_MISSING` and names the expected path

### Requirement: Template names are registered in the context registry

The generated `context-registry.d.ts` SHALL declare the global interfaces `Relkit.EmailTemplates` and
`Relkit.PdfTemplates`, each with one key per template file directly in `src/templates/emails/` and
`src/templates/pdfs/`, and none for a file in a subfolder. The `template` option of `defineEmail` and
`definePdf` SHALL be typed by these keys, so a name autocompletes and a typo is a type error.

#### Scenario: The registry lists the names

- **WHEN** the application has `src/templates/emails/order-receipt.tsx` and `src/templates/pdfs/invoice.tsx`
- **THEN** the registry declares `"order-receipt": true` in `EmailTemplates` and `invoice: true` in
  `PdfTemplates`

#### Scenario: A shared piece has no name

- **WHEN** the application has `src/templates/emails/components/email-layout.tsx` and
  `src/templates/pdfs/blocks/invoice-minimal.tsx`
- **THEN** neither `email-layout` nor `invoice-minimal` is a key of the registry, and `template:
"email-layout"` is a type error

#### Scenario: A registered name always resolves

- **WHEN** an email of any service sets `template` to a name in `EmailTemplates`
- **THEN** type-checking accepts it and the compiler resolves it

#### Scenario: A template is added while developing

- **WHEN** a developer saves a new `src/templates/emails/welcome.tsx` under `relkit dev`
- **THEN** the registry gains `welcome` and `template: "welcome"` type-checks

#### Scenario: Deterministic output

- **WHEN** the registry is generated twice from the same sources
- **THEN** both outputs are byte for byte the same, with names in sorted order

### Requirement: Descriptor ids are registered in the context registry

The generated `context-registry.d.ts` SHALL declare the global interfaces `Relkit.Emails` and `Relkit.Pdfs`,
each with one key per descriptor id of that kind, mapped to the type of the descriptor through a type-only
`import("…")` of its file. `TemplateProps` and `TemplateFor` of `relkit/emails` SHALL read `Relkit.Emails`,
and those of `relkit/pdfs` SHALL read `Relkit.Pdfs`, so a template names its descriptor by id and imports no
file of a service.

#### Scenario: The registry lists the ids

- **WHEN** the application has the email `orders.receipt` and the PDF `orders.invoice`
- **THEN** the registry declares `"orders.receipt"` in `Emails` and `"orders.invoice"` in `Pdfs`, each mapped
  to the type of its descriptor

#### Scenario: An id is added while developing

- **WHEN** a developer saves a new `emails/welcome.email.ts` with the id `accounts.welcome` under
  `relkit dev`
- **THEN** the registry gains `"accounts.welcome"` and `TemplateProps<"accounts.welcome">` type-checks

#### Scenario: Deterministic output

- **WHEN** the registry is generated twice from the same sources
- **THEN** both outputs are byte for byte the same, with ids in sorted order

### Requirement: An accidental shared template is a warning

`relkit check` SHALL warn with `RELKIT_TEMPLATE_SHARED_BY_NAME` when two or more descriptors of one kind
resolve to the same template and none of them sets `template`. The warning SHALL name the descriptors and
the template, and SHALL say to set `template` on the descriptors that share on purpose or to rename one
file. It SHALL NOT fail the check. A descriptor that reaches another's template through `template` SHALL get
no warning.

#### Scenario: Two services use one name

- **WHEN** `orders` and `billing` each have `pdfs/invoice.pdf.ts`, neither sets `template`, and both inputs
  fit `src/templates/pdfs/invoice.tsx`
- **THEN** `relkit check` passes with one `RELKIT_TEMPLATE_SHARED_BY_NAME` warning that names both
  descriptors and the template

#### Scenario: Sharing on purpose

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** `relkit check` reports no `RELKIT_TEMPLATE_SHARED_BY_NAME`

#### Scenario: The warning is answered

- **WHEN** both `invoice.pdf.ts` descriptors set `template: "invoice"`
- **THEN** `relkit check` reports no `RELKIT_TEMPLATE_SHARED_BY_NAME`

### Requirement: Each kind's assertion comes from its own entry

In `template-checks.ts`, the assertion of an email SHALL import `TemplateFor` from `relkit/emails` and the
assertion of a PDF from `relkit/pdfs`. The generator SHALL write the file whenever the project's
`tsconfig.json` lists it, empty when no descriptor is left.

#### Scenario: A project with PDFs only

- **WHEN** a project defines one PDF and no email
- **THEN** `template-checks.ts` imports nothing from `relkit/emails`, and `tsc --noEmit` passes without
  `react-email` installed

#### Scenario: The last descriptor is removed

- **WHEN** a project removes its only email and `tsconfig.json` still lists `template-checks.ts`
- **THEN** the generator writes an empty `template-checks.ts` and `tsc --noEmit` passes

### Requirement: Templates need their TypeScript settings

`relkit check` SHALL report `RELKIT_TEMPLATE_TSCONFIG` for an application with an email or a PDF whose
`tsconfig.json` lacks `"jsx": "react-jsx"`, does not include a template of the application, or lacks
`template-checks.ts` under `files`, and SHALL name each missing setting. It SHALL ask whether the template
files are among the files `tsconfig.json` includes and SHALL NOT require one pattern; for a template that is
not included, the message SHALL name the pattern `src/templates/**/*.tsx`.

#### Scenario: A template added by hand

- **WHEN** a developer writes a descriptor and a template without `relkit add` in a project whose
  `tsconfig.json` was never edited
- **THEN** `relkit check` reports `RELKIT_TEMPLATE_TSCONFIG` once and names the three settings

#### Scenario: The templates are included another way

- **WHEN** a project's `tsconfig.json` includes `src/**/*.tsx` and not `src/templates/**/*.tsx`, and has the
  other two settings
- **THEN** `relkit check` reports no `RELKIT_TEMPLATE_TSCONFIG`

### Requirement: `src/templates` cannot also be a service

`relkit check` SHALL fail with `RELKIT_TEMPLATES_FOLDER_TAKEN` for a flat-layout application that has a
service at `src/templates` and an email or a PDF. An application with that service and neither SHALL check
as before. `relkit migrate layout` SHALL leave `src/templates` in place and SHALL NOT edit a file in it.

#### Scenario: A service and an email

- **WHEN** a flat-layout application has `src/templates/service.ts` and `src/orders/emails/receipt.email.ts`
- **THEN** `relkit check` fails with `RELKIT_TEMPLATES_FOLDER_TAKEN` and names the service

#### Scenario: A service and no email or PDF

- **WHEN** a flat-layout application has `src/templates/service.ts` and neither an email nor a PDF
- **THEN** `relkit check` passes as it did before this change

#### Scenario: The layout is migrated

- **WHEN** `relkit migrate layout --write` runs on a flat-layout application whose template types its props
  with `TemplateProps<"orders.receipt">`
- **THEN** `src/templates` stays where it is, no file in it changes, the registry maps `"orders.receipt"` to
  the descriptor at its new path, and `relkit check` passes

### Requirement: Template props are checked against the descriptor's input

The generator SHALL write `.relkit/generated/template-checks.ts`, beside `route-module-checks.ts` and listed
under `files` in the project's `tsconfig.json`. For every descriptor it SHALL hold one assertion that the default export of
the resolved template satisfies `TemplateFor<"<id>">`, through a type-only import of the template. A
template whose props do not accept the input SHALL fail type-checking and `relkit check`, with a diagnostic
that names the descriptor and the template.

#### Scenario: The template expects a field the input lacks

- **WHEN** `src/templates/emails/order-receipt.tsx` requires a prop `trackingUrl` and the input of
  `order-receipt.email.ts` has none
- **THEN** `relkit check` fails and names the email, the template and `trackingUrl`

#### Scenario: Two descriptors on one template

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** `template-checks.ts` holds one assertion for each of the two descriptors against the same
  template

#### Scenario: Two services share a name with different inputs

- **WHEN** `orders` and `billing` each have `pdfs/invoice.pdf.ts`, and the input of `billing` lacks a field
  the template requires
- **THEN** `relkit check` fails for the `billing` descriptor and passes the `orders` one

#### Scenario: The registry cycle is accepted

- **WHEN** a descriptor's `template` is typed by the registry, the registry maps the descriptor's id to its
  type, and the template reads its props with `TemplateProps<"<id>">`
- **THEN** type-checking reports no circular reference error

### Requirement: The templates folder is a root with its own boundary

`src/templates` SHALL be a root of the application, beside `src/services`, `src/routes` and `src/platform`.
A file under it SHALL be allowed to import `src/platform` and other files under `src/templates`. It SHALL
NOT import a file of a service or of `src/routes`, as a value or as a type; the boundary error SHALL say
that a template types its props with `TemplateProps<"<id>">`.

#### Scenario: A template names its descriptor by id

- **WHEN** `src/templates/emails/order-receipt.tsx` types its props with `TemplateProps<"orders.receipt">`
  and imports nothing from `src/services`
- **THEN** `relkit check` reports no boundary error

#### Scenario: A template imports a service at run time

- **WHEN** a template has a value import from a file under `src/services`
- **THEN** `relkit check` reports the boundary error and names the import

#### Scenario: A template imports a descriptor as a type

- **WHEN** a template has
  `import type orderReceipt from "../../services/orders/emails/order-receipt.email.js"`
- **THEN** `relkit check` reports the boundary error, names the import and shows
  `TemplateProps<"orders.receipt">`

#### Scenario: A template imports a shared layout

- **WHEN** a template imports `EmailLayout` from `src/templates/emails/components/email-layout.tsx`
- **THEN** `relkit check` reports no boundary error

#### Scenario: Platform holds no template

- **WHEN** `relkit add email`, `relkit add pdf` and `relkit add pdf-block` have each run in an application
- **THEN** none of them wrote a file under `src/platform`

### Requirement: Templates are imported lazily by the manifest

The runtime manifest SHALL carry, for every email and PDF, a function that imports its resolved template
with a static path (`() => import("…/templates/emails/order-receipt.js")`). `relkit check`, graph
compilation and descriptor evaluation SHALL NOT load a template, `react`, `react-email` or `takumi-pdf`. The
production bundle SHALL follow the static path and include each template. No loader SHALL be added for
`.tsx`: the compiler and the Node TypeScript hooks handle it.

#### Scenario: Check loads no engine

- **WHEN** `relkit check` runs on an application with emails and PDFs
- **THEN** no module of `react`, `react-email` or `takumi-pdf` is loaded

#### Scenario: The first send loads the template

- **WHEN** a built server sends an email for the first time
- **THEN** it imports that email's template then, and a second send does not import it again

#### Scenario: The build includes templates

- **WHEN** `relkit build` runs on an application with an email
- **THEN** the build output contains the email's template, and `relkit start` renders it without the source
  tree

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

### Requirement: A check from cached results equals a clean check

A check that reuses results stored by an earlier process SHALL produce the same diagnostics, canonical
bytes, graph hash, activation fingerprint and generated outputs as a clean full check of the same source
state with an empty cache.

#### Scenario: Cached and clean results are compared

- **WHEN** a project is checked with a full cache, then with `--no-cache`
- **THEN** both runs report the same diagnostics and write byte-identical generated files

#### Scenario: A failed check is not stored

- **WHEN** a check ends with an error diagnostic
- **THEN** no whole-project result is stored for that state and the next run reports the error again

### Requirement: Exports and imports are discovered like other descriptors

The compiler SHALL treat a file that calls `exportService` or `importService` as a descriptor candidate
and SHALL evaluate it in the controlled child process. It SHALL read an imported service's members from
what `importService` returns and SHALL NOT scan a package's files for descriptors.

#### Scenario: An import is found

- **WHEN** `src/services/payments/service.ts` calls `importService`
- **THEN** the file is evaluated and the service `payments` is in the graph

#### Scenario: A package that is installed and not imported

- **WHEN** a package with exported services is installed and no `service.ts` imports it
- **THEN** the graph has none of its members

### Requirement: Imported members are graph nodes that record their package

Each member of an imported service SHALL be a graph node of its own kind, named `<folder>.<word>`, with
the exposure the export gives it, and SHALL record the package, its version, the export and the
member's name in the package. The same graph SHALL be produced on every run for the same sources and
installed versions.

#### Scenario: A function of an import

- **WHEN** `payments` imports the export `moyasar` of `relkit-moyasar` 1.2.0
- **THEN** the graph has the function `payments.createPayment`, public, recording `relkit-moyasar`,
  `1.2.0`, `moyasar` and `moyasar.createPayment`

#### Scenario: An internal member of the export

- **WHEN** an application function lists an internal function of the import
- **THEN** `relkit check` fails with `RELKIT_DEPENDENCY_PRIVATE`

### Requirement: Hook implementations are graph nodes

Each hook an import implements SHALL be a graph node of kind `hook`, named `<folder>.<hook>`, with an
edge for each dependency its implementation declares and an edge from every member of the import that
lists the hook.

#### Scenario: A hook that reads a database

- **WHEN** `getCustomer` in the import `payments` declares `databases: ["database"]`
- **THEN** the graph has the hook `payments.getCustomer` with an edge to the database service

### Requirement: The registry lists hooks, imports and database drivers

The generated context registry SHALL list, by name, every hook, every middleware a service owns, every import with the export it
mounts,
and the driver of every database service, so the option types of `importService` and the sibling
binding resolve without a file generated per import.

#### Scenario: A second database service is added

- **WHEN** the application adds a database service on SQLite and the project is checked
- **THEN** an import that supports SQLite offers that service's name for its `database` key

#### Scenario: An import is removed

- **WHEN** the folder of an import is deleted and the project is checked
- **THEN** its names are gone from the registry and every reference to them is a type error

### Requirement: A check of an application with imports is not served from a stale cache

The cached result of a check SHALL be used only when the name, version and contract of every imported
package are the same as when it was stored.

#### Scenario: A package is upgraded

- **WHEN** `relkit check` succeeds, an imported package is upgraded and no application file changes
- **THEN** the next `relkit check` evaluates the project again

### Requirement: Notifications are discovered and drawn

A `defineNotification` call SHALL be discovered by call and suffix (`*.notification.ts` in `notifications/`),
named `<service>.<word>`, registered in the context registry and bound by the manifest. The graph SHALL hold
a node per notification with its channels, its preference and whether it is a broadcast, an edge from each
descriptor that sends it, and an edge to the `push` entry it uses.

#### Scenario: Who sends this

- **WHEN** a function and an event function list one notification
- **THEN** its node has an edge from each

#### Scenario: A folder inside a service of the same name

- **WHEN** a service named `notifications` has `notifications/welcome.notification.ts`
- **THEN** the notification is `notifications.welcome`

### Requirement: The built-in service compiles like an import

The compiler SHALL find `defineNotificationsService` where it finds `importService`, and its members SHALL be
graph nodes marked as built in. An application without notifications SHALL compile to the same output as
before and do no added work.

#### Scenario: The members are in the graph

- **WHEN** an application mounts the service as `notifications`
- **THEN** the graph has `notifications.listInbox` and its entities, marked as built in, and the client
  contract has the functions the application's routes name

#### Scenario: An unchanged application

- **WHEN** an application without notifications is checked
- **THEN** its graph and manifest do not change

### Requirement: A constant registered twice is a check finding

The compiler SHALL report a constant name that two descriptors register as an error that names both
source locations.

#### Scenario: Two files register one name

- **WHEN** two service files register a constant with the same name
- **THEN** `relkit check` fails with one finding that names both files and lines
