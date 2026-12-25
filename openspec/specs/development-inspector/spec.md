## Purpose

Defines last-known-good development activation and a complete browser inspector that reads versioned APIs rather than reconstructing application or provider state.

## Requirements

### Requirement: Last-known-good candidate activation

The development supervisor SHALL obtain a fully validated candidate through compilation or a current integrity-checked development snapshot, start it, hash-check, version-check, and readiness-check it before activation. Any validation, compilation, startup, hash, API-version, or readiness failure SHALL leave the active generation serving traffic. Snapshot reuse SHALL consume one successful validation result without repeating the full check or bundling unchanged source. An actual safe generated application route SHALL be successfully probed before its generation is reported backend-ready; graph-serving readiness SHALL be used when examples are absent.

#### Scenario: Source change does not compile

- **WHEN** a developer saves invalid source while a valid generation is active
- **THEN** diagnostics update and the prior generation remains reachable on the stable development port

#### Scenario: Candidate is ready

- **WHEN** a candidate passes all verification
- **THEN** the supervisor atomically makes it active and emits a correlated generation-change event

#### Scenario: Prepared project is unchanged

- **WHEN** startup accepts a current valid snapshot
- **THEN** the supervisor verifies and activates its backend without another full source check, evaluator pass, or startup bundle

#### Scenario: Snapshot is unavailable or rejected

- **WHEN** the snapshot is missing, stale, corrupt, or incompatible
- **THEN** development follows full safe validation and activates only a successful current candidate, preserving the previous active generation on failure

#### Scenario: Candidate cannot serve its route

- **WHEN** a child binds a socket or reports a matching hash but its required route probe fails
- **THEN** the supervisor stops the failed candidate, preserves the previous active target, and emits no backend-ready claim for it

### Requirement: Stable proxy and bounded drain

The supervisor SHALL own a stable development address, proxy to one atomic active target, allow existing requests to finish on the prior generation, stop new prior-generation traffic, and cancel remaining work after the configured drain timeout.

#### Scenario: Long request spans a switch

- **WHEN** a candidate activates while an old request is in flight
- **THEN** new requests reach the candidate and the old request completes on its original generation unless drain timeout expires

### Requirement: Generation isolation and latest-change handling

Candidate generated outputs and runtime state SHALL be generation-specific, and source change coalescing SHALL preserve the latest source state without allowing an older candidate to overwrite a newer accepted generation.

#### Scenario: Rapid saves occur

- **WHEN** multiple source batches arrive during compilation
- **THEN** obsolete candidates cannot become active after a newer source version and the latest batch is eventually evaluated

### Requirement: Supervisor states match the activation protocol

The supervisor SHALL expose only `idle`, `compiling-candidate`, `starting-candidate`, `verifying-hash-and-readiness`, `switching`, `draining-previous`, and `active` as lifecycle states; compile/start/verification failures SHALL be recorded as outcomes that preserve the active generation rather than as an extra lifecycle state.

#### Scenario: Candidate verification fails

- **WHEN** a candidate has a graph/hash, protocol, or readiness failure
- **THEN** the candidate is stopped, the failure outcome and diagnostics are emitted, and the supervisor returns to the appropriate `active` or `idle` state

### Requirement: Versioned protected inspector APIs

An explicitly enabled development bridge SHALL provide authenticated live graph/descriptors, safe environment metadata, diagnostics, runtime projections, redacted collection and permitted actions. Historical requests/logs/traces SHALL be served by the standalone tool's store. Production SHALL register neither bridge nor rich inspection APIs, irrespective of legacy environment overrides.

#### Scenario: Local job retry is requested

- **WHEN** the development inspector calls the protected retry action for an eligible dead-letter job
- **THEN** the application's runtime/provider boundary validates mode, identity, authorization, operation ID and state before applying and recording the action

#### Scenario: Production control is unauthenticated

- **WHEN** an unauthenticated client calls a local control endpoint in production
- **THEN** the inspection endpoint is absent and no action occurs

### Requirement: Inspector is an API-only consumer

The standalone inspector SHALL consume versioned bridge APIs/streams and own its diagnostic history. It SHALL NOT scan application source, import handlers/live runtime objects, read provider files, resolve application environment values or construct application cloud/model clients. UI server code SHALL keep bridge credentials server-side.

#### Scenario: Inspector server bundle is scanned

- **WHEN** inspector imports and browser payloads are examined
- **THEN** they contain only tool-owned UI/protocol/history dependencies and no application handler, provider/model implementation or live runtime object; browser payloads contain no server credentials

### Requirement: Complete inspector navigation

The inspector SHALL provide overview, graph, routes, middleware, functions, jobs, events/listeners, buckets, cache, emails, PDFs, notifications, tools, agents, requests, logs, traces, environment metadata, diagnostics, and API reference list/detail destinations. Emails, PDFs and Notifications SHALL be entries under Runtime.

#### Scenario: Full fixture is inspected

- **WHEN** the deterministic commerce example is active
- **THEN** every required navigation destination renders its matching graph/API data, the active graph hash is visible, and the API reference represents the same generation

#### Scenario: Emails and PDFs are listed from the graph

- **WHEN** the commerce example defines the email `orders.receipt` and the PDF `orders.invoice`
- **THEN** the Emails page lists `orders.receipt`, the PDFs page lists `orders.invoice`, and each row opens a
  detail page with an input pane, a preview pane and actions

### Requirement: Route, middleware, function, and request workflows

Route pages SHALL link matching middleware and show coverage; middleware pages SHALL show path, execution order, source, and linked matching routes; function pages SHALL show schemas, declared and observed edges, limits, source, invocation, logs, and traces; request detail SHALL show its complete correlated timeline.

#### Scenario: Route middleware is inspected

- **WHEN** a developer opens a route with matching middleware
- **THEN** each `always` or `conditional` relationship links to a canonical middleware detail page and displays its execution order

#### Scenario: Request composer succeeds

- **WHEN** a developer submits valid composer values
- **THEN** the backend request runs, the response is shown, and the new request record and trace are linked and appear live without page reload

#### Scenario: Composer validation fails

- **WHEN** submitted values violate the route contract
- **THEN** the UI shows safe field-level or response validation feedback and links any resulting request record

### Requirement: Live resilient diagnostics and telemetry

The inspector SHALL reconnect SSE by cursor, update live requests/logs/generation/diagnostics, and keep the active application UI usable when a candidate is invalid. Routine Inspector server banners and HTTP access output SHALL be transient, verbose-only diagnostics that are not persisted. Inspector HTTP 5xx responses, compilation failures and crashes SHALL remain visible as safe diagnostics.

#### Scenario: Invalid candidate follows valid traffic

- **WHEN** compilation diagnostics arrive while the active generation continues handling requests
- **THEN** the UI shows both current diagnostics and the still-active graph/request stream

#### Scenario: Inspector navigation emits access output

- **WHEN** routine Inspector page or backend-proxy requests complete below status 500
- **THEN** default terminal and persisted logs remain unchanged while verbose mode can display the transient output

### Requirement: Safe project-relative source links

Source metadata SHALL stay project-relative, and local editor links SHALL be generated only for configured editor choices in local development.

#### Scenario: Source link is rendered

- **WHEN** a descriptor includes a project-relative file, line, and column
- **THEN** the inspector builds a local editor link without exposing an arbitrary absolute server path to non-local clients

### Requirement: Accessible critical interactions

Navigation, search/filtering, request composition, detail sheets, graph exploration, local actions, approvals, diagnostics, trace exploration, and live status SHALL have semantic labels, visible focus, and keyboard-operable critical flows, with stable test IDs used only where semantics are insufficient.

#### Scenario: Keyboard-only route invocation

- **WHEN** a user navigates and submits the route composer without a pointer
- **THEN** focus, labels, errors, submission behavior, response links, and sheet dismissal remain usable and testable

### Requirement: Responsive accessible inspector shell

The inspector SHALL provide a responsive collapsible navigation shell, global search, active-generation health, graph identity, light/dark themes, visible focus, reduced-motion support, and semantic keyboard-operable controls.

#### Scenario: Inspector is used on a narrow viewport

- **WHEN** a developer opens the inspector on a supported mobile-width viewport
- **THEN** primary navigation, current health, content, and critical actions remain available without horizontal page overflow

#### Scenario: Reduced motion is requested

- **WHEN** the browser requests reduced motion
- **THEN** non-essential transitions and graph animations are disabled without removing state feedback

### Requirement: Consistent resource exploration

Resource list pages SHALL share accessible server-backed search, supported filters, cursor pagination, loading/empty/error states, and quick-detail sheets while retaining canonical linkable detail routes.

#### Scenario: A filtered result is opened

- **WHEN** a developer filters resources and opens a quick detail sheet
- **THEN** the sheet is keyboard accessible and offers a canonical detail link without replacing URL-addressable navigation

### Requirement: Interactive accessible application graph

The graph SHALL support pan, zoom, fit, minimap, controls, search, kind filters, declared-versus-observed edge styling, and node details while retaining a semantic relationship table fallback.

#### Scenario: Graph is explored without a pointer

- **WHEN** a keyboard or screen-reader user explores the application graph
- **THEN** the relationship table exposes the same nodes/edges and links to the same details as the visual canvas

### Requirement: Trace tree and waterfall

Trace detail SHALL open from the trace list in a half-width sheet with reduced horizontal padding and present spans and lifecycle events as numbered steps ordered by their recorded timestamps. Each title SHALL be followed by one metadata row containing absolute date/time, concise non-redundant context, and duration text where applicable, plus a single-line ellipsized JSON input preview and expandable span hierarchy. A continuous neutral main connector SHALL show primary execution while lifecycle events branch from it with aligned elbow connectors, terminating at the final step without a trailing connection. The timeline SHALL not render duration-track backgrounds. Error steps SHALL use a non-color-only highlighted treatment. Selected spans SHALL open in a smoothly animated nested sheet and display captured redacted input, output, execution outcome, and metadata as separate sections. It SHALL also provide available resource metadata, correlated logs/work links, search, and error filtering using only redacted API data. Disabled, empty, or truncated capture SHALL be identified explicitly rather than inferred from metadata or outcome.

#### Scenario: Failed trace is inspected

- **WHEN** a trace contains a failed nested span
- **THEN** the developer can locate it by hierarchy or error filter, inspect safe attributes/logs, and navigate to correlated records

### Requirement: Inspector presents the domain model

The Inspector SHALL provide domain list and detail views backed by service graph nodes and SHALL group all domain-owned public and internal functions, events, errors, jobs, tools, agents, caches, buckets, generated artifacts, dependencies, and routes. Flat and grouped applications SHALL use the same logical domain identities and exposure; `services` SHALL NOT appear as an extra domain or identity prefix. Source navigation SHALL use actual project-relative paths for the matching generation, without independent filesystem layout discovery.

#### Scenario: Developer inspects a domain

- **WHEN** the developer opens the orders domain
- **THEN** the Inspector distinguishes public and internal artifacts and links its routes and service dependencies

#### Scenario: Grouped generation replaces flat source

- **WHEN** a validated grouped generation becomes active after a service move
- **THEN** domain navigation retains orders as its logical identity and current source links target `src/services/orders/`, while historical records use matching generation data or explicitly show source unavailable

### Requirement: Specialized services expose safe details

Database and authentication domains SHALL display only serializable schema/model, dialect, base-path, protected-route, and dependency metadata and SHALL not expose clients, credentials, handlers, callbacks, or secrets.

#### Scenario: Database service is inspected

- **WHEN** the database domain detail is loaded
- **THEN** tables, safe column metadata, selectors, and custom method names are visible without a live database object

### Requirement: Inspector presents authored event functions

Event views SHALL join generated trigger-to-event and trigger-to-function edges to show authored event functions as consumers, and function views SHALL distinguish callable and event-only invocation modes while retaining publisher, delivery, retry, replay, and dead-letter state.

#### Scenario: Event detail renders consumers

- **WHEN** an event has publishers and multiple event functions
- **THEN** the page links each authored function, shows its independent runtime state, and exposes no selector expansion or hidden listener function

### Requirement: Inspector presents integration topology safely

Inspector SHALL show each logical resource, capability, entry, adapter, declared features, required binding value names, and selected integration package/version without displaying resolved values, credentials, implementation objects, or arbitrary module paths.

#### Scenario: Mixed cache topology is inspected

- **WHEN** an application has two `cache` entries, one serving a cache and the other a channel and agent state
- **THEN** each feature shows the entry it uses, and no view shows a resolved URL or credential

### Requirement: Inspector presents local service lifecycle

Local Inspector APIs and views SHALL show planned, starting, healthy, unhealthy, stopped, detached, and blocked lease states plus binding, recipe, plan-hash, and safe health metadata; non-local Inspector access SHALL expose no local control operations.

#### Scenario: Local service health fails

- **WHEN** a required Redis recipe does not become healthy
- **THEN** Inspector shows the binding-scoped diagnostic while the last-known-good application generation remains active

### Requirement: Inspector presents complete telemetry before export sampling

Request, log, trace, diagnostic, and generation views SHALL use redacted local retention independently of external sampling and SHALL separately display exporter selection, health, dropped-export counters, and sampling decisions. During persistence startup they SHALL disclose buffered state; dropped or unflushed early records SHALL be identified explicitly as incomplete history rather than complete persistence.

#### Scenario: Trace is not exported

- **WHEN** external sampling excludes a trace
- **THEN** its retained local timeline remains navigable and the view indicates only that external export was skipped

#### Scenario: Early history is incomplete

- **WHEN** delayed persistence causes bounded early retention to overflow or shutdown cannot finish its flush
- **THEN** the view reports safe loss counts and incomplete history instead of presenting an empty or complete timeline

### Requirement: Inspector verifies activation cohorts

Generation state and readiness APIs SHALL report the composite activation fingerprint, and the supervisor SHALL refuse a candidate whose graph, manifest, runtime-integration, or override identity differs from the expected cohort.

#### Scenario: Candidate has stale local overrides

- **WHEN** readiness reports an override generation from another graph
- **THEN** activation fails safely and Inspector identifies the mismatched cohort member

### Requirement: Live request execution inspection

Inspector SHALL support request to trace to selected-span navigation while execution is active and afterward. Waterfalls SHALL show nesting, timestamp offsets, durations and parallel branches; instantaneous events SHALL appear distinct from timed spans. A completed trace header SHALL prefer the authoritative request-completion record and show start time, end time and full duration. Retained redacted input and output SHALL appear on their corresponding steps, including the terminal HTTP outcome. HTTP outcome SHALL be separate from child-operation outcome and middleware duration labeled inclusive.

#### Scenario: Developer opens paused HTTP request

- **WHEN** a request is paused during execution
- **THEN** Inspector shows HTTP arrival and active work immediately, then updates through response completion, failure, timeout, cancellation or explicit incomplete/abandoned state without losing prior steps

### Requirement: Complete selected span panel

A selected span SHALL show identity, name/kind, parent, times, duration, status/outcome, captured redacted attributes, resource attributes, events, links, correlated logs and safe errors. Logs and events SHALL remain separate. Missing/truncated/dropped data SHALL be explicit; source links SHALL resolve only against matching generation/graph data or show source unavailable.

#### Scenario: Span selection survives refresh

- **WHEN** a relevant trace/origin update arrives or the browser reconnects
- **THEN** selected identity is preserved, current details reload without duplicates, and unrelated updates do not trigger refresh

### Requirement: Independent trace and continuation browsing

Trace browsing SHALL remain available without an HTTP request, including schedules, standalone invocations, event deliveries and job attempts. Producer/consumer links SHALL navigate separately displayed asynchronous continuations, fan-out, retry attempts and work active after HTTP completion, using accessible labels/icons rather than color alone.

#### Scenario: Request enqueues retrying work

- **WHEN** HTTP completes and a job fails then retries
- **THEN** both attempt traces are navigable from the request without extending the HTTP duration

### Requirement: Inspector visualizes workflow topology

Inspector SHALL expose graph definitions as a first-class `Graphs` destination in the main sidebar, separate from agent chat and from the application dependency graph. Each selected graph SHALL display explicit start/end, registered nodes, conditional and dynamic routes, parallel branches and joins, loops, and subgraphs using deterministic stable layout.

#### Scenario: Parallel conditional graph is opened

- **WHEN** a graph contains parallel branches, a join, and command destinations
- **THEN** a top-to-bottom canvas starts at `START`, ends at `END`, and the accessible relationship fallback makes all possible routes and synchronization visible without executing predicates or models

#### Scenario: Graph catalog is opened

- **WHEN** the user selects `Graphs` in the main sidebar
- **THEN** Inspector lists only `defineGraph` definitions and opens their node topology without routing through an agent detail or chat page

### Requirement: Definitions and execution instances remain distinct

Inspector SHALL distinguish static workflow definitions from live and historical node/task attempts, preserving retries, loops, graph revisions, nested scopes, and observed dynamic transitions.

#### Scenario: Node retries

- **WHEN** one node has multiple attempts
- **THEN** Inspector retains each attempt and does not overwrite history on the node definition

### Requirement: Inspector renders selected public state and human input

Inspector SHALL show authorized selected state on its owning execution and render waiting-input forms from the persisted response schema using the same typed continuation operation as generated clients.

#### Scenario: Todo agent pauses

- **WHEN** a todo-enabled agent reaches a boolean human-input pause
- **THEN** its current todo list remains visible and the form submits a boolean reply to the same thread

### Requirement: Inspector chat uses reusable presentation components

Inspector SHALL use transport-independent shadcn chat presentation while retaining RELKIT as the sole execution, state, transport, persistence, and authorization owner.

#### Scenario: Assistant response streams

- **WHEN** a response arrives incrementally
- **THEN** the transcript, scrolling behavior, Markdown, tools, todo state, and activity panels update without an AI SDK or CopilotKit runtime

### Requirement: Workflow inspection is accessible and responsive

Workflow search, pan/zoom controls, minimap, expand/collapse, node details, chat, todo state, tool activity, and human-input forms SHALL expose semantic labels, visible focus, keyboard operation, reduced-motion behavior, and responsive layout.

#### Scenario: Graph and chat are used by keyboard

- **WHEN** a user explores a workflow and resumes an interruption without a pointer
- **THEN** topology, current status, input validation, submission, and focus remain understandable and operable

### Requirement: TJ-036 Inspector definitions and run filters

Inspector MUST separate definitions from runs and support required server-side filters.

#### Scenario: Inspector definitions and run filters

- **WHEN** Inspector filters a history containing queued, sleeping and running work by running
- **THEN** only evidenced executing work matches; uncertain native phases are explicitly marked and definitions remain separate

### Requirement: TJ-037 Bounded and partial Inspector results

Inspector MUST paginate bounded native queries and disclose unavailable services/approximate counts.

#### Scenario: Bounded and partial Inspector results

- **WHEN** one service in an aggregate run query is unavailable
- **THEN** healthy services still return bounded results and the response names the unavailable service instead of showing zero

### Requirement: Inspector jobs navigation and detail keep resources distinct

The existing Jobs area SHALL provide Definitions, Runs, Schedules and Services, with linked task details. Definitions SHALL show API name, durable ID, explicit/implicit and retired status, task version/build, service, execution mode, policy/capabilities, schedules and health even with no runs. Run details SHALL separate native/normalized state, attempts/waits, I/O availability, progress/content, logs/traces, related runs/agents, resources and controls. Missing native evidence SHALL be visible and never synthesized.

#### Scenario: No history exists

- **WHEN** a job is defined but never triggered
- **THEN** its definition is shown independently of the empty run list

#### Scenario: Expired or redacted output

- **WHEN** a selected historical run lacks viewable output
- **THEN** detail reports why instead of showing fabricated empty success

### Requirement: Native filters, aggregate pages and live refresh remain bounded

Required native run filters SHALL include service/job/task/status/accepted-time and exact run ID. Optional version/build/started/completed/timezone/scope/tags/correlation/parent/failure/attempt filters SHALL be supported explicitly or disabled/rejected. Running SHALL mean evidenced executing work; active SHALL distinguish uncertainty. Pages SHALL be stable newest-first, default 25/max 100, with filter/identity-bound cursors and bounded per-service merge. Live insertions SHALL not reshuffle selected historical rows; filters SHALL persist in URL and live refresh SHALL pause/resume.

Aggregate continuation SHALL advance each service only through rows actually returned, preserve unread native rows across API restarts and obey the cursor byte bound without embedding payloads. Unsafe native continuation SHALL fail explicitly rather than skip/duplicate results. Unavailable services SHALL not become exhausted or silently rejoin a later page if recovery invalidates global ordering; refreshed queries SHALL include them with honest availability/counts.

#### Scenario: One service times out

- **WHEN** an aggregate page spans a healthy and an unavailable service
- **THEN** the page contains bounded healthy results, per-service cursors and explicit partial/count uncertainty

#### Scenario: Filter changes

- **WHEN** a user changes status or identity with an old cursor
- **THEN** the old cursor is rejected and a fresh page is requested

#### Scenario: New run arrives during selection

- **WHEN** a historical page is selected while refresh receives new runs
- **THEN** the UI shows new runs available without replacing the selected row

#### Scenario: Uneven native pages are merged

- **WHEN** two services each return 25 candidate rows but only 25 total rows are emitted
- **THEN** subsequent pages after an API restart include the unconsumed rows exactly once, rather than advancing both cursors past their entire fetched pages

#### Scenario: Missing service recovers

- **WHEN** a previously unavailable service recovers with runs newer than an already paginated partial result
- **THEN** the UI requires a refreshed query to include those runs without presenting silently reordered or globally complete history

### Requirement: Inspector controls share authorization and accessible behavior

Trigger/cancel/retry/schedule controls SHALL use the common operation layer plus Inspector privileges, bounded forms/batches and explicit impact confirmation for destructive/bulk operations. Request receipts SHALL remain pending until native evidence confirms finality. Unsupported actions SHALL explain their capability restriction. Closing/disconnecting Inspector SHALL never cancel work. Existing production exposure defaults and keyboard/status/reduced-motion/accessibility behavior SHALL remain enforced.

#### Scenario: Cancel clicked

- **WHEN** an operator submits cancellation for active work
- **THEN** the UI displays the request receipt and waits for native finality

#### Scenario: Narrow screen or keyboard user

- **WHEN** a user navigates long IDs, filters and run details without a pointer
- **THEN** controls have accessible names, visible focus, non-color status and usable responsive layout

### Requirement: Backend and support readiness are independent

Independently invoked inspector and persistent telemetry initialization, and optional bridge acquisition, SHALL remain outside backend activation readiness dependencies. Backend activation SHALL still require current environment validation, required provider health, worker registrations, and matching activation overrides. Invalid explicit bridge configuration SHALL fail validation; valid but slow, unavailable, or failed support startup SHALL produce bounded safe diagnostics and accurate independent status without stopping a healthy backend or bypassing required application initialization.

#### Scenario: Inspector and storage are delayed

- **WHEN** inspector readiness or telemetry store initialization is deliberately delayed past backend activation
- **THEN** the public backend route responds successfully while support status remains starting or unavailable

#### Scenario: Required service is unhealthy

- **WHEN** an application-required provider, database/auth initialization, or worker registration is not ready
- **THEN** application activation stays blocked even though optional support services are independent

#### Scenario: Healthy local services are prestarted

- **WHEN** declared local services are already healthy with matching ownership, plan, and protocol
- **THEN** the session adopts them safely without reprovisioning and backend startup remains subject to the readiness target

### Requirement: Prepared activation retains generation lifecycle ownership

Fast activation SHALL preserve the stable proxy, lifecycle states, cohort verification, latest-epoch switching, generation isolation, bounded drain, and last-known-good behavior. Cancellation and shutdown SHALL stop accepting new traffic, finalize owned watchers/readers/fibers, terminate and reap owned children, and bound support flush. Detached or user-owned services SHALL remain under their existing ownership policy.

#### Scenario: Edit races activation

- **WHEN** source changes after snapshot validation but before switching, or rapid newer candidates arrive
- **THEN** stale validation cannot authorize activation of a later source epoch and obsolete work cannot replace a newer accepted generation

#### Scenario: Child process fails

- **WHEN** a candidate exits before activation or reports a wrong generation/cohort
- **THEN** it is reaped, diagnostics identify the failure, and the previous generation continues serving without a false Ready message

#### Scenario: Command is cancelled during acquisition

- **WHEN** interruption occurs during preparation, startup, verification, or switching
- **THEN** all acquired resources settle within their cleanup bounds and traffic is never switched to an unverified generation

#### Scenario: Shutdown overlaps streaming and support startup

- **WHEN** shutdown occurs with an in-flight response, pending inspector startup, and buffered telemetry
- **THEN** existing bounded drain applies, support children are reaped, telemetry flush is bounded, loss is reported safely, and no owned process or watcher is stranded

#### Scenario: Session bridge survives generation retirement

- **WHEN** a new validated generation activates and the old generation drains
- **THEN** session listener/credential/discovery identity remains stable, active-generation routing switches atomically and old cleanup cannot remove the session descriptor

### Requirement: Layout rebuilds preserve active behavior and persistent state

Development SHALL detect moves and service-boundary additions/deletions and SHALL retain the last-known-good application when an intermediate or final layout is invalid. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Successful regeneration SHALL replace only owned generated/build artifacts and SHALL NOT delete persistent job state, agent journals, runtime state, or observability records. Changed executable fingerprints SHALL still obey existing cohort and accepted-work version routing; source movement SHALL NOT authorize activation of an incompatible old build.

#### Scenario: Watch observes an incomplete manual move

- **WHEN** a move temporarily leaves missing or mixed boundaries
- **THEN** diagnostics show the invalid candidate while the previous generation and Inspector graph continue serving until a valid complete candidate passes activation checks

#### Scenario: Compatible move is restarted

- **WHEN** a complete grouped application is prepared and restarted against its existing compatible state
- **THEN** durable and historical records remain accessible under their original logical identities and only a verified current executable cohort activates

### Requirement: Standalone inspection has independent distribution and lifetimes

The publishable @relkit/inspector SHALL own launcher, existing UI server, collector and storage workers as one scoped process tree. The private UI workspace SHALL have the distinct name @relkit/inspector-ui. CLI artifacts SHALL contain no inspector distribution, UI dependencies or store, including optional dependencies.

#### Scenario: Tool runs outside the repository

- **WHEN** a packed standalone tool is installed and invoked through relkit-inspector --project-root .
- **THEN** traced assets, declared runtimes, licenses and supported native dependencies resolve without checkout paths, and history is stored in the project rather than package-runner caches

#### Scenario: Tool and backend stop independently

- **WHEN** either process is stopped or the tool is uninstalled
- **THEN** the other retains its independent lifetime and ordinary backend development remains functional

### Requirement: Inspection launch choices are explicit

Enablement, tool installation and tool execution SHALL be separate actions. Launch-time project/connection/credential/target/history options SHALL be trusted operator inputs, not browser-editable settings. Explicit version-tested runner execution SHALL NOT modify application dependencies or store project history in runner caches.

#### Scenario: Browser requests a new target or file

- **WHEN** a UI request attempts to override a launch-time target, connection path, credential or history root
- **THEN** the request is rejected without reading arbitrary files or forwarding credentials

### Requirement: Bridge sessions own discovery across reloads

The development session SHALL own its listener, fresh session identity/credential and discovery descriptor. Successful candidate validation SHALL precede atomic active-generation switching. Rejected candidates SHALL preserve the prior active generation. A full session restart SHALL replace identity/credentials; prepared artifacts SHALL contain no reusable session secrets.

#### Scenario: Repeated successful and rejected reloads occur

- **WHEN** candidates alternate between valid and invalid states
- **THEN** only verified generations become active, the bridge has no duplicate listener, old in-flight records retain generation attribution and retired candidates cannot delete live discovery

#### Scenario: Validly configured bridge cannot bind

- **WHEN** bridge binding or later service operation fails
- **THEN** inspection reports unavailable with bounded recovery, backend readiness remains accurate and no UI/storage is launched as fallback

### Requirement: Private discovery is session specific and ownership safe

Descriptors under ignored .relkit/connections/ SHALL contain protocol/project/session identity, actual endpoint, process metadata, creation time and session authentication material only. Publication SHALL use owner-only permissions where supported, atomic replacement, containment/symlink checks and ownership-aware cleanup.

#### Scenario: Descriptor publication or cleanup races another session

- **WHEN** two sessions publish or an old session exits
- **THEN** neither overwrites nor deletes the other's descriptor and no arbitrary environment, provider/model secret, configuration or payload appears

#### Scenario: Symlink escapes the connection directory

- **WHEN** a connection path resolves outside permitted containment or to a foreign owned file
- **THEN** publication/cleanup rejects the path without altering its target

### Requirement: Discovery authenticates live identity and rejects ambiguity

Discovery SHALL read descriptors without executing configuration. A compatible live session SHALL be verified by authenticated project/session/protocol/capability handshake rather than PID existence. No-session rediscovery SHALL be bounded; multiple compatible sessions SHALL require explicit connection-file selection.

#### Scenario: Two live compatible sessions exist

- **WHEN** project discovery finds two valid sessions without explicit selection
- **THEN** the tool reports ambiguity and never silently chooses the newest

#### Scenario: Descriptor is stale incompatible or foreign

- **WHEN** its claimed identity does not authenticate or its project/protocol is incompatible
- **THEN** the tool rejects/reports it without reusing credentials or deleting foreign files

### Requirement: Every bridge operation is authenticated and constrained

Bridge operations SHALL enforce authentication, host/origin validation, body limits and state-changing-request protection. Credentials SHALL remain absent from URLs, browser bundles and ordinary logs. Non-loopback access SHALL require explicit network and credential configuration; storage and protocol versions SHALL be independent.

#### Scenario: Token origin or payload is invalid

- **WHEN** a request has missing/wrong credentials, a foreign origin/host, malformed payload or cross-project identity
- **THEN** it fails safely before data disclosure or mutation

#### Scenario: Agent capability is unavailable

- **WHEN** a connected app has no agent execution selected
- **THEN** the handshake/view exposes structured unavailability without importing agent SDKs into the bridge or UI tool

### Requirement: Inspector controls retain application authorization and mutation identity

Actions SHALL execute in the application's runtime/provider boundary with existing authorization, validation and operation-ID/idempotency behavior. Lost responses SHALL NOT cause blind mutation retry. Stale session/generation-bound control requests SHALL fail safely.

#### Scenario: Action response is lost during restart

- **WHEN** a mutation may have been accepted but its response is lost and the session changes
- **THEN** the tool exposes the original operation identity/unknown outcome and does not resubmit blindly or authorize the stale request against another session

### Requirement: Inspector Docker distribution is independent and restricted

A versioned inspector image SHALL include required runtimes, UI/native assets, non-root execution, signal cleanup and distinct listening/disconnected versus connected-ready health. It SHALL require only narrow read-only connection/secret directory mounts and an explicit persistent history volume, never app source/dependencies/environment or Docker socket.

#### Scenario: Application restarts while container stays running

- **WHEN** discovery files are atomically replaced and credentials rotate in the directory mount
- **THEN** the container rediscovers and authenticates the new session without relying on a bind mount pinned to the replaced file

#### Scenario: Documented host and network configurations run

- **WHEN** Docker Desktop host, Linux host-gateway and private-network examples execute
- **THEN** explicit reachable bridge bindings, target overrides, file credentials and network restrictions work, UI publication defaults to host loopback and project/session checks remain enforced

#### Scenario: Container is recreated

- **WHEN** the same project history volume is reattached
- **THEN** diagnostic history persists and signals clean up the tool process tree without stopping the backend

### Requirement: Standalone views preserve selected feature behavior

The existing graph, traces, logs, jobs, agents and supported actions SHALL remain functional for selected application capabilities, with useful unavailable/partial states otherwise. UI behavior SHALL retain existing accessibility, responsive presentation and API-only boundaries.

#### Scenario: Browser performs real inspection work

- **WHEN** browser acceptance navigates selected feature data, follows traces, invokes permitted actions and reconnects after interruption
- **THEN** observed results match the active/historical identity and no homepage-only result substitutes for feature acceptance

### Requirement: Event and job actions

The Inspector SHALL let developers publish and replay events, trigger jobs, and retry or cancel event
deliveries from the UI, through the existing authorized action API.

#### Scenario: Replay an event

- **WHEN** a developer replays a delivered event in the Inspector
- **THEN** its consumers receive it again and the action appears in the history

#### Scenario: Trigger a job

- **WHEN** a developer triggers a job with valid input from the Inspector
- **THEN** a run starts and its page opens

### Requirement: MCP tools page

The Inspector SHALL list the application's MCP-exposed tools with their schemas and SHALL let
developers call them.

#### Scenario: Call an MCP tool

- **WHEN** a developer calls an MCP tool from the Inspector
- **THEN** the call runs through the common engine and its trace opens

### Requirement: Documented Inspector API for other clients

The Inspector API SHALL be documented as a development protocol so that clients other than the
bundled UI, including `relkit mcp` and a possible hosted Inspector, can use it.

#### Scenario: Inspector API reference

- **WHEN** the docs are built
- **THEN** the Inspector API reference lists every endpoint with its version and authentication

### Requirement: Lists state their order and their totals

A list SHALL be ordered as its heading says, and a number shown as a count SHALL be the count of matching records; when only a page or a sample is loaded the interface SHALL say so.

#### Scenario: Requests list with more records than one page

- **WHEN** more requests are retained than one page holds
- **THEN** the first page shows the newest requests and the heading says newest first

#### Scenario: Overview with more requests than its sample

- **WHEN** the overview computes a rate from the latest 100 requests while more are retained
- **THEN** the tile is labelled as covering the latest 100

### Requirement: A failed request explains itself

The request detail SHALL show, when retained, the declared error code of an application failure, the issue codes and paths of a validation failure, the redacted cause of an internal failure, and the captured input and result of the invocation. It SHALL NOT promise data that no backend records.

#### Scenario: Declared domain error

- **WHEN** a request ended with a declared application error
- **THEN** the detail shows that error's identifier and links to its contract

#### Scenario: Internal failure in development

- **WHEN** a request ended with an internal failure
- **THEN** the detail shows the redacted cause recorded for it

### Requirement: Actions say why they cannot run

An action that the application refuses, or that the active backend does not provide, SHALL show the reason in plain language next to the control, including that Inspector actions run without a user session when that is why the application refused. An action that changes state SHALL ask for confirmation and SHALL validate its input against the declared schema first.

#### Scenario: Invoking a protected function

- **WHEN** a function with an access rule is invoked from the Inspector and the application answers 401
- **THEN** the result says the application refused the call because no user session is attached

#### Scenario: Event publish with an invalid payload

- **WHEN** the payload does not satisfy the event schema
- **THEN** the action is not sent and the failing fields are shown

### Requirement: The application's state is shown separately from the Inspector's

The interface SHALL distinguish its own stream to the Inspector process from the Inspector's session with the application, SHALL show on every page when the application is unreachable, and SHALL say when no development session has been found and what it is waiting for.

#### Scenario: Development server stops

- **WHEN** the development server stops while the Inspector is open
- **THEN** within the stream's reconnect interval every page shows that the application is unreachable and that retained history is still available

#### Scenario: No development session

- **WHEN** the Inspector starts and no development session exists for the project
- **THEN** the terminal and the interface say that no running session was found and how to start one

### Requirement: Contracts are shown as declared

Channel parameters, replay settings and every other declared field the detail page displays SHALL come from the application graph unchanged.

#### Scenario: Channel with parameters and a replay window

- **WHEN** a channel declares parameters and a replay window
- **THEN** its detail page shows both

### Requirement: Empty pages say why they are empty

A page with nothing to show SHALL say whether the application declares none, no record matches the active filters, or the data could not be loaded.

#### Scenario: Application without jobs

- **WHEN** the application declares no jobs
- **THEN** the jobs pages say that no jobs are declared and do not report an unavailable service

### Requirement: Inspector shows entities, statements and migrations

The Inspector map SHALL show database, entity and view nodes with their edges. A request's trace SHALL have a
Database tab that lists its statements in order. A Database page SHALL rank slow statements and show the
pending migrations of each database service. None of them SHALL show a client, a credential, a connection
value or a parameter value outside `development-redacted` mode.

#### Scenario: A trace with database calls

- **WHEN** a developer opens the trace of a request that ran three statements
- **THEN** the Database tab lists the three statements in order, with duration and target

#### Scenario: A pending migration

- **WHEN** a database service has a pending migration
- **THEN** the Database page shows the service, the migration name and the command to apply it

#### Scenario: Data ownership

- **WHEN** a developer opens the map of an application with two database services
- **THEN** each entity is shown under its database, and each function is linked to the databases it declares

### Requirement: Email and PDF input pane

The detail page of an email or a PDF SHALL show a form built by `SchemaForm` from the descriptor's `input`
and a picker of the descriptor's examples, with the first example loaded. The preview SHALL re-render on
every change of the form. The page SHALL link to the descriptor and to the resolved template file.

#### Scenario: The first example loads

- **WHEN** a developer opens an email with the examples `paid` and `refunded`
- **THEN** the form holds the values of `paid` and the preview shows the email rendered with them

#### Scenario: An input changes

- **WHEN** a developer edits a field of the form
- **THEN** the preview shows the new render

#### Scenario: Source links

- **WHEN** a developer opens the detail page of `orders.receipt`
- **THEN** it links to `emails/order-receipt.email.ts` of its service and to
  `src/templates/emails/order-receipt.tsx`

#### Scenario: No examples

- **WHEN** a descriptor declares no examples
- **THEN** the form is empty, and the page says that the descriptor has no examples to preview

### Requirement: Email preview pane

An email's preview SHALL show the rendered HTML in a sandboxed `iframe` set through `srcdoc`, with tabs for
HTML, plain text and source, and the subject, the sender and the size above it. It SHALL offer width presets
of 375, 600 and full, and a drag handle.

#### Scenario: The three tabs

- **WHEN** a developer switches between the tabs
- **THEN** they see the rendered email, its text part and its HTML source, all from the same render

#### Scenario: A narrow client

- **WHEN** a developer selects the 375 preset
- **THEN** the preview frame is 375 pixels wide and the email reflows

#### Scenario: The preview cannot run scripts

- **WHEN** a template's HTML contains a script
- **THEN** the script does not run in the preview frame

### Requirement: Email light and dark preview

An email's light and dark toggle SHALL set the preview frame's colour scheme and add an inversion emulation,
labelled as an emulation. The page SHALL state that the dark preview shows what a client that honours
`prefers-color-scheme` or inverts colours would do, and that it cannot promise what Gmail or Outlook render.

#### Scenario: The dark preview is labelled

- **WHEN** a developer switches an email preview to dark
- **THEN** the frame uses the dark colour scheme, and the page shows that the result is an emulation and
  names what it cannot promise

### Requirement: Email test send and outbox

An email's page SHALL offer **Send test**, which takes a recipient, asks for confirmation and sends through
the configured entry when its variables are set, or to the local outbox otherwise; the dialog SHALL name
which. An **Outbox** tab SHALL list each email the local outbox holds with its rendered body, its status
and, when scheduled, its time. A test sent through an entry SHALL also be stored there, marked with the
entry's key.

#### Scenario: A test is sent

- **WHEN** a developer enters a recipient, chooses Send test and confirms
- **THEN** the email is sent through the entry the email selects, and the Outbox tab lists it with its
  rendered body and the entry's key

#### Scenario: An entry without its variables

- **WHEN** the application has `email: resend()`, `RESEND_API_KEY` is not set and a developer opens Send
  test
- **THEN** the dialog says the test goes to the local outbox and names the variable

#### Scenario: An email a handler sent in development

- **WHEN** a handler sends an email under `relkit dev` in an application with an email entry
- **THEN** the Outbox tab lists it, because development sends to the local outbox

#### Scenario: No entry is configured

- **WHEN** the application has no email entry and a developer confirms a test send
- **THEN** the email is stored in the outbox and nothing leaves the machine

#### Scenario: A test is cancelled

- **WHEN** a developer dismisses the confirmation dialog
- **THEN** nothing is sent

#### Scenario: A scheduled email in the outbox

- **WHEN** a handler schedules an email and later cancels it, with no email entry
- **THEN** the Outbox tab lists it first as `scheduled` with its time and then as `canceled`

### Requirement: PDF preview pane

A PDF's preview SHALL show the rendered bytes in the existing `<object>` blob viewer, with the page count and
the file size. It SHALL offer fit-to-width zoom and page-size presets of A4 and Letter. A preset other than
the descriptor's `size` SHALL be a preview override, labelled as a size the application does not produce.
The page SHALL state that a PDF has a fixed page: the viewer scales and the page size can change, and the
content does not reflow like HTML.

#### Scenario: A page size is chosen

- **WHEN** a developer selects the Letter preset for a descriptor whose `size` is `a4`
- **THEN** the document re-renders with Letter pages, the page count updates, and the page says the
  application renders A4

#### Scenario: The viewer is resized

- **WHEN** a developer narrows the PDF preview
- **THEN** the page scales to fit, and the page shows that the content does not reflow

### Requirement: PDF light and dark preview

When a PDF's input schema has a field named `theme`, the light and dark toggle SHALL set that field and
re-render. Otherwise the toggle SHALL change only the viewer chrome.

#### Scenario: The toggle drives the theme field

- **WHEN** the schema has `theme` and a developer switches to dark
- **THEN** the form's `theme` becomes `dark` and the document re-renders with it

#### Scenario: No theme field

- **WHEN** the schema has no `theme` and a developer switches to dark
- **THEN** the viewer chrome changes and the document is not rendered again

### Requirement: PDF actions

A PDF's page SHALL offer **Download**, which saves the rendered bytes under the descriptor's file name. The
Inspector SHALL NOT write to a bucket: the action vocabulary gains no bucket write action.

#### Scenario: A document is downloaded

- **WHEN** a developer chooses Download
- **THEN** the browser saves the rendered bytes under the descriptor's file name

#### Scenario: No bucket write

- **WHEN** a client sends `bucket.put` or `pdf.save`
- **THEN** the bridge refuses it as outside the vocabulary

### Requirement: Email and PDF bridge actions

The action vocabulary SHALL gain `email.render`, `email.send` and `pdf.render`, beside `function.invoke`,
through the existing authorized action API. Each action SHALL validate its input against the descriptor's
schema and SHALL appear in the action history. `pdf.render` SHALL accept an optional `size` for the
Inspector's presets; `render` of a handler's PDF client SHALL NOT.

#### Scenario: A size for a preview

- **WHEN** the Inspector sends `pdf.render` with `size: "letter"` for a descriptor whose `size` is `a4`
- **THEN** the returned document has Letter pages, and `context.pdfs.<name>.render(input)` still returns A4

#### Scenario: An invalid input

- **WHEN** `pdf.render` receives an input that fails the schema
- **THEN** the action fails with the validation issues and the form shows them on their fields

#### Scenario: An unknown action

- **WHEN** a client sends `email.delete`
- **THEN** the bridge refuses it as outside the vocabulary

#### Scenario: An action is recorded

- **WHEN** a developer sends a test email
- **THEN** the action history shows `email.send` with the email's id and its outcome

### Requirement: Previews are rendered by the application

`email.render` and `pdf.render` SHALL run in the application process, so a preview is what production
produces. A saved template SHALL re-render through the existing development reload. Previews SHALL respect
`maxPreviewBytes`.

#### Scenario: A template is saved

- **WHEN** a developer saves a change to a template while its detail page is open
- **THEN** the preview shows the new render without a manual refresh

#### Scenario: A preview above the limit

- **WHEN** a rendered PDF is larger than `maxPreviewBytes`
- **THEN** the page says the preview is too large, shows the size and still offers Download

### Requirement: Emails, PDFs and the outbox are read through the Inspector API

The Inspector API SHALL return the emails and the PDFs of the graph, each with its id, service, source file,
resolved template file, input schema and examples in declared order, and the emails the local outbox holds,
each with its status, its time and its rendered body. Both SHALL be read-only. In an application started
outside `relkit dev` the outbox SHALL be empty, with the reason.

#### Scenario: The list of emails

- **WHEN** the Emails page loads
- **THEN** the API returns each email with its template file and its examples in declared order

#### Scenario: The outbox is read

- **WHEN** the Outbox tab loads after a handler sent two emails under `relkit dev`
- **THEN** the API returns both, in send order, with their status and rendered body

#### Scenario: An application outside development

- **WHEN** the Outbox tab loads in an application started with `relkit start`
- **THEN** the API returns no email and the tab says the application has no local outbox

### Requirement: Test sends need the bridge and a confirmation

Where the bridge is disabled, which is the default in production, no `email.send` SHALL be accepted. Where
it is enabled, `email.send` SHALL be refused unless its input carries the confirmation the dialog gives, and
a refused action SHALL send and store nothing.

#### Scenario: A send without the confirmation

- **WHEN** a client sends `email.send` with a recipient and without the confirmation
- **THEN** it is refused with the reason, and nothing is sent or stored

#### Scenario: A send without the bridge

- **WHEN** `email.send` reaches an application whose bridge is not enabled
- **THEN** it is refused with the reason, and nothing is sent

### Requirement: Inspector presents imported services

The Inspector SHALL mark an imported service as imported and SHALL show its package, version and
export, each requirement with the entry it is bound to, each variable by name without its value, each
hook with whether the application implements it or the default applies, and its props.

#### Scenario: A service page

- **WHEN** a developer opens the service `payments`, imported from `relkit-moyasar` 1.2.0
- **THEN** the page shows an "Imported" badge, `relkit-moyasar@1.2.0`, the export `moyasar`, and
  `cache → requests`, `storage → receipts`, `database → database`

#### Scenario: A hook with a default

- **WHEN** the import does not implement `describePayment`
- **THEN** the hook is listed as "default"

#### Scenario: An imported entity

- **WHEN** a developer opens the entity `paymentsPayments`
- **THEN** it is marked read-only for the application and names the import that owns it

#### Scenario: A hook call in a trace

- **WHEN** a developer opens the trace of a request that ran `payments.createPayment`
- **THEN** the hook call appears as a child span named `payments.getCustomer`

### Requirement: A service's own middleware shows where it is mounted

The Inspector SHALL list the middleware a service owns on its service page, with each path a
middleware file mounts it at, or "not mounted".

#### Scenario: An import's middleware is off

- **WHEN** the import `analytics` has `track` and no middleware file mounts it
- **THEN** its service page lists `analytics.track` as not mounted

### Requirement: Notifications page

The Inspector SHALL list the application's notifications with their channels and preference, and SHALL mark a
broadcast. A notification's page SHALL preview each channel from an example or a form, offer a test send
unless it is a broadcast, and show the local outbox and the latest deliveries with kind, state, attempts and
last error. It SHALL NOT show a device address.

#### Scenario: A broadcast

- **WHEN** a developer opens a notification with `broadcast: true`
- **THEN** the page previews its push and offers no test send

#### Scenario: A preview

- **WHEN** a developer picks the example `dhl` of `orders.orderShipped`
- **THEN** the page shows the inbox row and the push it would produce, and nothing is stored

#### Scenario: Nothing yet

- **WHEN** the application has no notification
- **THEN** the page says so and names the command that adds one

### Requirement: Notification bridge actions

The action vocabulary SHALL gain `notification.preview` and `notification.send`. `notification.send` SHALL
take a user ID and an input, SHALL be refused without a confirmation, and SHALL be refused for a broadcast.
Both SHALL validate the input and appear in the action history.

#### Scenario: A test send of a broadcast

- **WHEN** a client sends `notification.send` for a notification with `broadcast: true`
- **THEN** the bridge refuses it with a code and no provider is called

#### Scenario: An unconfirmed send

- **WHEN** a client sends `notification.send` without a confirmation
- **THEN** the bridge refuses it with a code and nothing is stored

#### Scenario: A confirmed send

- **WHEN** a developer confirms a test send to a user
- **THEN** it follows the same path as a handler's send, with that user's preferences
