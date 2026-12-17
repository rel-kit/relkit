## Purpose

Defines the deterministic evidence, layered tests, phase gates, documentation checks, and scope/security acceptance required before the RelKit POC can be released.

## Requirements

### Requirement: Normative layered verification

The repository SHALL provide type fixtures, unit/schema tests, compiler/graph fixtures, provider contracts, runtime/HTTP integration, restart recovery, inspector API/browser E2E, generator smoke, Pulumi plan/mock/cloud, container lifecycle, and security/redaction coverage using the tools and repository layout defined by v3.

#### Scenario: Merge-blocking verification runs

- **WHEN** `bun run verify` is executed from a clean supported checkout
- **THEN** it runs frozen install/no-diff, format, lint, boundaries, typecheck/type fixtures, core/provider/integration/restart/inspector/generator/build/generated-file/security checks in documented order

### Requirement: Deterministic compiler and type evidence

Type fixtures SHALL assert the complete public inference boundary and expected failures, while compiler fixtures SHALL compare exact normalized diagnostics/exit codes/graph bytes and recompile under shuffled roots/order/time/process conditions.

#### Scenario: Golden contract changes

- **WHEN** a compiler or graph change modifies expected golden output
- **THEN** ordinary tests fail until goldens are deliberately updated with the documented opt-in command and the contract change is reviewed

### Requirement: Honest reusable provider contracts

Every standard bucket/cache implementation SHALL run shared logical contracts against supported protocol variants, and unsupported behavior SHALL be explicitly represented. S3 contracts SHALL cover AWS-style, R2-style, and MinIO-style endpoints; Redis contracts SHALL cover Redis/Valkey-compatible endpoints with TLS/authentication where applicable.

#### Scenario: Provider capability differs

- **WHEN** two providers differ on signed URLs, ordering, durability, or distributed coordination
- **THEN** each suite asserts the declared capability and common behavior while explicitly testing the unsupported result

#### Scenario: Bucket protocol matrix runs

- **WHEN** shared bucket tests run against AWS-style, R2-style, and MinIO-style endpoints
- **THEN** credentials, metadata, listing, cancellation, and signed URLs satisfy or explicitly reject the same declared contract

#### Scenario: Cache protocol matrix runs

- **WHEN** shared cache tests run against Redis, Valkey, and Upstash-compatible URLs
- **THEN** TLS/authentication, TTL, JSON values, deletion, and numeric increment satisfy the same declared contract

### Requirement: Failure injection and recovery proof

Test providers SHALL expose the named v3 failure points around writes, leases, handler-success/ack gaps, fan-out, observability rotation, provider lifecycle, and model/tool turns so tests prove data-integrity and at-least-once recovery claims.

#### Scenario: Acknowledgement gap is injected

- **WHEN** a durable job/event handler succeeds and the process fails before acknowledgement
- **THEN** restart testing observes possible duplicate execution and preserved safe state rather than assuming exactly-once delivery

### Requirement: Isolated deterministic tests

Each test SHALL use a unique temporary state root, deterministic IDs/time unless explicitly testing real time, isolated providers/telemetry, dynamic or no ports, bounded shutdown, and optional failed-state retention.

#### Scenario: Tests run concurrently

- **WHEN** independent runtime/provider tests execute in parallel
- **THEN** they do not share `.relkit/state`, observability files, provider instances, or fixed ports

### Requirement: Security verification covers every output

Security tests SHALL recursively scan terminal, JSON logs, local records, generated artifacts, graph/plan, HTTP APIs, SSE, server-rendered HTML, browser network responses, snapshots, and deployment reports for synthetic secrets and forbidden internal types/imports.

#### Scenario: Raw secret reaches any sink

- **WHEN** a scan detects one configured raw synthetic secret
- **THEN** the corresponding merge/release gate fails regardless of other functional test success

### Requirement: Packed and production-path acceptance

Release verification SHALL test packed packages and generator artifacts, the separately installed standalone inspector, production builds/containers, real supervisor/browser flows, OpenAPI/Scalar protection, Pulumi preview, and an isolated AWS stack rather than relying solely on workspace links, mocks, or manual checks.

#### Scenario: Workspace tests pass but package is broken

- **WHEN** a packed package cannot generate, install, build, start development without a repository inspector path, serve the documented route and explicitly selected API reference, or shut down cleanly
- **THEN** release acceptance fails even if workspace unit tests passed

### Requirement: Performance is baselined before optimization

The release record SHALL measure compile sizes/times, invocation and route overhead, local job/event throughput, stream latency, inspector graph rendering, and candidate activation at the defined descriptor scales, without making Rust or another subsystem a prerequisite.

#### Scenario: First stable baseline is recorded

- **WHEN** the complete fixture and scale generators are reproducible
- **THEN** results, environment, and commands are stored as the comparison baseline and later optimization decisions require measured regressions

### Requirement: Documentation is executable evidence

Searchable getting-started, feature, CLI, testing, deployment, architecture, migration, and troubleshooting documentation SHALL match released APIs and commands and SHALL be followed verbatim on a clean environment as part of release acceptance.

#### Scenario: New developer flow is verified

- **WHEN** a reviewer uses only the documentation to create, test, inspect, use the API reference, build, preview, and clean up an application
- **THEN** each command and documented code example succeeds as written or the release gate is rejected

### Requirement: Final cross-role release approval

The final gate SHALL include clean install/verify, browser, container, packed generator, deployment, secret/declaration/scope scans, artifact checksums, release notes, performance results, AWS destroy evidence, and recorded approval by compiler/graph, runtime/reliability, developer-experience, observability/security, inspector/frontend, cloud/deployment, and release owners.

#### Scenario: One required owner or evidence item is missing

- **WHEN** Gate 16 is reviewed without a required result or sign-off
- **THEN** the POC remains unaccepted

### Requirement: Final product acceptance is internally consistent

The released graph, manifest, runtime APIs, inspector, generated project, OpenAPI/client, deployment plan, and cloud resources SHALL represent the same active contracts and stable identities, with all v3 authoring, runtime, recovery, security, and scope criteria passing.

#### Scenario: Inspector and runtime disagree

- **WHEN** an acceptance test detects that a displayed graph contract differs from active runtime or deployment behavior
- **THEN** Gate 16 fails until the inconsistency is fixed and regression evidence is added

### Requirement: Developer-first contract matrix

Acceptance SHALL cover every supported route method/segment/inference/override, uploads and limits, local/shared rate limits, typed callback events, config precedence, nested CLI help, OpenAPI/Scalar security, documentation search/generation, canonical examples, packaged development, and inspector accessibility.

#### Scenario: Public capability changes

- **WHEN** a public framework feature is added or modified
- **THEN** its owning focused tests, canonical commerce example, and user documentation change together before verification can pass

#### Scenario: Inference output changes

- **WHEN** route or event inference changes graph, OpenAPI, client, or registry output
- **THEN** deterministic type/compiler/integration goldens fail until the behavioral contract is deliberately reviewed

### Requirement: Documentation generation is deterministic

Generated API/CLI references, search data, and AI-readable documentation SHALL be reproducible, linked, and checked without hand edits, and public examples SHALL type-check and execute.

#### Scenario: Generated reference is stale

- **WHEN** public JSDoc or CLI metadata changes without regenerating its reference output
- **THEN** verification fails with the stale generated paths

#### Scenario: Documentation link or example breaks

- **WHEN** a guide contains a broken internal link or non-working executable example
- **THEN** documentation verification fails before release

### Requirement: Inspector accessibility and visual regression are focused

Browser acceptance SHALL cover semantic keyboard flows and a bounded set of representative responsive/theme visuals for the shell, resource table/sheet, graph, trace waterfall, and API reference rather than snapshotting every page.

#### Scenario: Critical inspector UI regresses

- **WHEN** a representative critical flow loses its accessible name, keyboard operation, redaction, responsive layout, or expected visual structure
- **THEN** focused browser acceptance fails

### Requirement: Simplified authoring has layered acceptance evidence

The repository SHALL provide type, unit, compiler, runtime, HTTP, template, documentation, and packaged-product evidence for services, inferred IDs, structured requests, descriptor invocation, function-derived tools, retry hints, and AI SDK v7 integration without requiring cloud credentials or paid model calls.

#### Scenario: Public declarations are checked

- **WHEN** type fixtures compile
- **THEN** service members, `function.invoke`, `function.asTool`, `tool.invoke`, optional IDs, structured request parameters, error retry forms, and agent model selectors infer their intended types while unsafe or ambiguous forms fail

#### Scenario: Compiler fixtures run twice

- **WHEN** fixtures with inferred IDs and services compile in shuffled order and different roots
- **THEN** IDs, graph, manifest, OpenAPI tags, diagnostics, generated clients, and hashes are deterministic, and collision fixtures fail with both source locations

#### Scenario: Invocation matrix runs

- **WHEN** one function is invoked standalone, from another function, over HTTP, by a job/event, and as a tool
- **THEN** validation, errors, limits, service middleware, context isolation, parent/child traces, dynamic edges, cycle rejection, and cleanup satisfy the same common-engine contract

#### Scenario: AI matrix runs offline

- **WHEN** OpenAI and Anthropic configuration, default resolution, exact model selection, tool calls, approvals, invalid output, cancellation, and limits are tested
- **THEN** official AI SDK test doubles provide deterministic evidence with no network or resolved secret in any artifact

### Requirement: Domain-first services have layered release evidence

Release verification SHALL cover service identity and typing, flat and grouped domain discovery and boundaries, graph/manifest contracts, database and Better Auth lifecycle, route protection order, Inspector presentation, generated templates, canonical examples, documentation, and migration diagnostics without cloud credentials or paid calls. Previously valid flat applications SHALL remain passing compatibility fixtures; removed layer-first and removed authoring patterns SHALL remain rejection fixtures.

#### Scenario: Breaking release is verified

- **WHEN** focused and full repository verification run against migrated source and legacy fixtures
- **THEN** valid flat and grouped domain applications pass, removed legacy patterns fail with actionable diagnostics, runtime resources drain safely, and generated artifacts contain no live values or secrets

### Requirement: Event-function authoring has layered acceptance evidence

Acceptance SHALL verify event registry inference, narrowed publication clients, event-only restrictions, authored-function graph lowering, provider fan-out/recovery, Inspector projections, exact deployment permissions, and clean generated projects without legacy event APIs.

#### Scenario: Breaking event API is accepted

- **WHEN** repository type, compiler, contract, runtime, Inspector, deployment, example, generator, and documentation cohorts run
- **THEN** valid event functions pass, all forbidden invocation/target paths fail, and source/export scans find no listener or selector compatibility surface

### Requirement: Provider architecture has layered cohort evidence

Acceptance SHALL combine type tests, protocol and normalization unit tests, compiler determinism and stale-artifact tests, runtime lifecycle and explicit-replacement tests, generated-project smoke tests, integration package packing, the image test, Inspector tests, and full repository verification.

#### Scenario: Contract cohort is partially stale

- **WHEN** graph, manifest, runtime-integration plan, or override generation does not match the expected fingerprint
- **THEN** the relevant build, runtime, supervisor and Inspector tests prove rejection before activation or mutation

### Requirement: Telemetry and documentation are release evidence

Acceptance SHALL prove complete redacted Inspector persistence despite export sampling, independent Sentry/OTLP failure behavior, CloudWatch host routing, executable examples, generated API/CLI reference freshness, search/link correctness, docs build, landing accessibility/responsiveness, and visual inspection of changed product surfaces.

#### Scenario: External exporter drops a trace

- **WHEN** export sampling or failure prevents remote delivery
- **THEN** tests still find the complete redacted local timeline and safe exporter diagnostic in Inspector

### Requirement: End to end instrumentation evidence

Release evidence SHALL cover commerce middleware/database/cache/nested functions/event fan-out/job retry, agent/tools, outbound clients and deliberately paused live HTTP execution with explicit relationship assertions. The first invoice attempt SHALL observe a bucket failure then request retry through the declared-error mechanism.

#### Scenario: Browser follows execution

- **WHEN** acceptance runs against the real Inspector and Bun host
- **THEN** a developer can inspect active and terminal work, span metadata/logs, async retries, direct trace navigation, reconnect and missing/truncated state

### Requirement: Instrumentation verification gates

Verification SHALL cover concurrent async context, validation/admission, exactly-once completion, observer failures, streaming/bodyless/early-host paths, durable restart and malformed metadata, mocked AWS, indexed storage parity/limits/retention, OTLP/privacy/bundle safety and exporter outages. Strict OpenSpec, repository verify, restart/integration/security, generated-project and browser checks SHALL have recorded outcomes. HTTP/operation/query/heap performance SHALL be compared to baseline and median overhead above 5 percent or p95 above 10 percent investigated, not advertised as guarantees.

#### Scenario: Environment is unavailable

- **WHEN** an environment-dependent check cannot run
- **THEN** evidence explicitly records the unavailable check without claiming success or running unapproved paid cloud work

### Requirement: Every scaffold kind has executable template coverage

Acceptance verification SHALL run every add kind against temporary projects generated from the minimal, API, and agent templates and SHALL require the resulting project to pass `relkit check`. Service bundle snapshots SHALL verify both deterministic files and normalized graph relationships.

#### Scenario: Full bundle is tested across templates

- **WHEN** the generator acceptance matrix adds a full service to each template
- **THEN** every project checks successfully and the normalized relationship snapshots agree

### Requirement: Discovery and route generation cover ambiguity and path shapes

Tests SHALL cover discovery with multiple services, functions, events, tools, prompts, models, and custom profiles, plus root, static, dynamic, required catch-all, optional catch-all, normal route, service route, and route-method collision behavior.

#### Scenario: Dynamic nested route is generated

- **WHEN** `/users/:id/details` is supplied
- **THEN** acceptance verifies the route file at `src/routes/users/[id]/details/route.ts` and the compiler recovers the same route path

### Requirement: Singleton scaffolds cover every supported dialect

Tests SHALL cover standalone database and auth-chained database generation for SQLite, PostgreSQL, and MySQL, including singleton collisions, schema export collisions, dialect-specific drivers, and Better Auth tables and mounts.

#### Scenario: Auth chains MySQL database creation

- **WHEN** auth generation selects MySQL in a project without a database
- **THEN** the generated project checks with the MySQL Better Auth schema and contains no generic `items` table

### Requirement: Transaction rollback is proven under injected failures

Acceptance tests SHALL inject installation and validation failures and prove removal of new files, restoration of previous bytes, file modes, and lockfile, and preservation of unrelated dirty files.

#### Scenario: Installation mutates lockfile then fails

- **WHEN** an injected installer changes `bun.lock` before returning failure
- **THEN** rollback restores the exact original lockfile and all scaffold-touched paths

### Requirement: Packed creation and interaction paths are equivalent

Packed-artifact smoke tests SHALL exercise both creation entrypoints, interactive choices through an injected prompt driver, and chained headless add commands, with prompts and progress absent from JSON output.

#### Scenario: Prompt driver and flags choose the same project

- **WHEN** an injected prompt sequence and explicit flags resolve identical create and add choices
- **THEN** their normalized results and generated project bytes are identical

### Requirement: Provider runtime and documentation evidence is complete

Verification SHALL cover event and job runtime registration and lifecycle on Postgres, use the connected Redis and S3 conformance suites and the test fakes of `@relkit/testing`, and regenerate and test CLI, onboarding, add-command, database/auth, and development services documentation without cloud cost.

#### Scenario: Repository verification runs locally

- **WHEN** the change is prepared for release without cloud authorization
- **THEN** CLI, compiler, test-fake, generator, integration, docs, typecheck, guardrail, and full local verification suites pass

### Requirement: TJ-041 Regression and native evidence

Supported capabilities MUST reference passing native and failure-recovery tests, and existing Relkit verification MUST remain green.

#### Scenario: Regression and native evidence

- **WHEN** an SDK, backend or image version changes
- **THEN** its affected native/recovery fixtures must pass before the capability is promoted as supported

### Requirement: Native semantics and fault matrix gate release

Every advertised native capability SHALL reference passing pinned native and restart/failure evidence. This change's F01–F28 matrix, complete type/schema/naming/provider fixtures and deterministic controller/property cases SHALL be executable for the in-scope Inngest local path. Trigger native/Docker evidence and Pulumi, AWS, and managed-cloud evidence are explicitly deferred from this change's completion gate; those modes MUST remain labeled not-tested and MUST NOT be advertised as passed. Mocks alone SHALL not certify durability, retries, sleep, concurrency, cleanup, scheduling or version routing. Coverage SHALL target at least 90 percent of new validation/binding/watch branches with mutation checks for tenant guards, abort cleanup, stale epochs, duration conversion and retry multiplication.

The RG01–RG13 review regressions in design §18.9 SHALL also have evidence in their designated suites. Native semantics SHALL use real native fixtures; whole-application discovery/uniqueness SHALL use compiler fixtures rather than isolated TypeScript assertions.

#### Scenario: A supported feature has no evidence

- **WHEN** a capability report marks native or adapter support without a passing applicable fixture
- **THEN** release validation fails

#### Scenario: Crash fixture is mocked

- **WHEN** sleep recovery is tested only by throwing a JavaScript exception
- **THEN** native certification remains incomplete until the required process/container failure test passes

#### Scenario: Review gap has no executable evidence

- **WHEN** a completed checklist claims a review regression is covered only by planning prose or the wrong test layer
- **THEN** the completion audit remains incomplete until the designated behavior is exercised

### Requirement: Release distinguishes core readiness from full provider completion

Core readiness SHALL require task/job APIs, deterministic binding, Inngest account-free durable tasks plus native scheduling, typed secure clients, bounded Inspector, migration/docs/scaffold and relevant restart/security/package tests. Trigger and Pulumi/AWS/managed-cloud evidence are deferred by explicit scope decision rather than treated as passed. Unavailable or deferred modes SHALL mean not tested, not passed; billable acceptance SHALL require isolated explicitly authorized credentials and budget.

#### Scenario: Deferred adapter evidence is absent

- **WHEN** Trigger evidence is absent from this change's explicitly deferred scope
- **THEN** the evidence report keeps Trigger not-tested and does not block the Inngest completion gate or advertise Trigger support

#### Scenario: Hosted credentials absent

- **WHEN** local tests pass without managed-provider credentials
- **THEN** hosted support stays unverified and no billable test is attempted

### Requirement: Verification preserves the repository release path

Focused jobs suites SHALL be wired into existing test orchestration, verification, prepush, docs/reference and packed scaffold/CI checks. Existing functions/events/agents/storage/cache/local-service/deployment boundaries SHALL remain covered. Controller/load fixtures SHALL include 100 unique watches, 1000 shared observers and 10000 create/dispose cycles with bounded metrics; native quota-aware sizes SHALL be recorded rather than claimed as universal throughput.

#### Scenario: Observer lifecycle stress runs

- **WHEN** the declared fixture completes repeated connect/disconnect/dispose and Strict Mode cycles
- **THEN** resource counts return to baseline within the cleanup bound and retained state stays scope-correct

### Requirement: Specialized package migration has complete source and reviewer coverage

Acceptance of the specialized package migration SHALL account for every authored TypeScript file beneath `packages/better-auth` and `packages/providers-standard`, and beneath the database module of `packages/relkit`, including root tests, configuration, and hidden or ignored authored files. Generated output, dependencies, binaries, and vendor code SHALL be explicitly excluded. Every implementation phase SHALL end with independent review of every changed TypeScript file, including added, moved, and supporting files outside the primary package roots, against the use-effect contract and public compatibility requirements. Findings SHALL be resolved and affected checks rerun before phase acceptance.

#### Scenario: A file needs no runtime migration

- **WHEN** an inventoried file is a pure helper, React integration, type-only companion, or empty compatibility entrypoint
- **THEN** acceptance records its reviewed disposition and does not manufacture unrelated services or runtime features solely to change that file

#### Scenario: Review covers the actual final diff

- **WHEN** a phase is ready for acceptance
- **THEN** an independent reviewer reads each changed TypeScript file through EOF, checks applicable lifecycle/concurrency/error/observability/schema/documentation behavior, and rechecks files changed to address findings

### Requirement: Specialized migration is accepted against the linked regression demo

Final acceptance SHALL replay the existing credential-free regression demo and retained generated-host fixture suites against the changed framework build and correctly resolved workspace links, including origin security, invalid agent input, invalid channel parameters, stream cancellation/presence cleanup, and browser behavior. Focused database/auth tests SHALL supplement those broader checks when the demo does not exercise the specialized packages. Evidence SHALL identify the tested checkout/build, commands, outcomes, runtime endpoints, link resolution, and known baseline failures without overwriting historical results.

#### Scenario: Demo links resolve another checkout

- **WHEN** demo dependencies or running server artifacts resolve to the original checkout instead of the candidate implementation
- **THEN** the replay does not qualify as candidate acceptance until the correct links and build are used

#### Scenario: Historical diagnostic checks fail

- **WHEN** a retained diagnostic reproduces a previously documented unrelated finding
- **THEN** acceptance records the baseline and candidate outcomes separately and does not describe the failing command as passed or silently clear the finding

#### Scenario: Optional paid or environment-dependent evidence is unavailable

- **WHEN** a paid model probe is not authorized, or a required local prerequisite is unavailable
- **THEN** its outcome is recorded as not run or blocked, historical provider evidence remains historical, and missing required offline evidence prevents a complete offline acceptance claim

### Requirement: Empty standard provider package has an explicit compatibility decision

Acceptance SHALL document the current purpose, runtime consumers, release/build references, and retention or retirement decision for `providers-standard`. This migration SHALL preserve its empty public compatibility surface; a future retirement SHALL require coordinated consumer and release-tooling migration rather than introducing artificial runtime functionality.

#### Scenario: Package has no authored runtime implementation

- **WHEN** the package audit finds only an empty export and infrastructure references
- **THEN** the migration records why the compatibility package is retained and verifies that obsolete runtime exports remain absent

### Requirement: Generated backend startup has a reproducible packed baseline

Before optimization, acceptance SHALL record a repeatable packed-package baseline using the same external command-to-correct-response boundary used for final readiness certification. The earlier roughly seven-second observation SHALL remain historical context, not per-stage attribution. Baseline and candidate records SHALL identify package/tool versions, host, commands, artifacts, expected response, prerequisite state, individual samples, and optional stage timing without replacing total elapsed time.

#### Scenario: Baseline is captured

- **WHEN** current packed packages generate and install a fresh project outside the repository
- **THEN** the benchmark records `bun dev` invocation through first correct public backend response, raw durations and environment before runtime optimization

### Requirement: Packed readiness uses the complete command-to-response clock

The benchmark SHALL start a monotonic clock immediately before spawning the generated project's `bun dev` command and stop only after receiving and validating the complete first correct HTTP response through its public development address. Bun dispatch, CLI startup, cache verification, service adoption, child execution, route loading, supervisor activation, proxying, and probe overhead SHALL remain inside that interval. Packed packages SHALL resolve outside the workspace without contributor overrides or a previously running backend. Polling interval SHALL be bounded at no more than 5 ms and no interval or command overhead SHALL be subtracted.

#### Scenario: Ready banner precedes serving

- **WHEN** a process prints Ready or binds its port before the expected backend response works
- **THEN** the timer continues and the banner/bind cannot qualify as a passing sample

#### Scenario: Response body is incorrect

- **WHEN** HTTP succeeds but returns a placeholder, wrong greeting, wrong status, or stale generation/cohort
- **THEN** the attempt does not qualify and remains recorded as failed if the correct response is not obtained within the bound

#### Scenario: Poll observes a response after the threshold

- **WHEN** correct complete response observation occurs at or above 1,000 ms
- **THEN** the sample fails without subtracting polling delay or rounding it below the threshold

### Requirement: Every supported creation combination passes every measured start

Release readiness SHALL measure every valid runtime-affecting combination on every Tier 1 runtime with
20 fresh-installed starts and 20 unchanged restarts, requiring exact complete responses, clean
shutdown and the 30-second terminal deadline. A template that ships a `compose.yaml` SHALL have its
services started with `docker compose up -d --wait` from that file before its first start, and
stopped with their volumes after its last; the service start SHALL NOT count toward the measured
start. Reports SHALL keep every attempt, the host, identities, median, p95 and maximum. One-second
performance results SHALL be reported separately and SHALL NOT alone block readiness. Results SHALL
set which combinations creation reports as tested.

#### Scenario: One combination has a slow run

- **WHEN** one required run is at or above 1,000 ms despite a passing median or p95
- **THEN** strict performance certification fails and the slow attempt remains recorded; release
  readiness passes only if all functional requirements pass

#### Scenario: A template with services is measured

- **WHEN** the `agent`, `fullstack` or `tasks` template is measured
- **THEN** the creation check starts the services of the template's `compose.yaml` first, and the
  project starts with the connection values that file's services serve

#### Scenario: Default combination fails

- **WHEN** default minimal creation lacks current passing evidence on any Tier 1 runtime
- **THEN** the release is blocked and another template cannot replace the default acceptance gate

#### Scenario: An offered combination is unmeasured

- **WHEN** a valid combination has no current evidence
- **THEN** creation offers it with an untested warning and release readiness lists it as unmeasured

#### Scenario: Tool or template identity changes

- **WHEN** relevant tool, runtime, package, template, configuration, or protocol identity changes
  after measurement
- **THEN** affected evidence is stale and creation reports the combination as untested until it is
  measured again

### Requirement: Readiness probes use actual generated behavior

Example-bearing projects SHALL be timed against an actual safe generated backend route with its expected status/body; fullstack SHALL use API `/hello`, independently of web-page readiness. Jobs projects SHALL use their actual generated safe example route and SHALL retain required native certification. Without examples, acceptance SHALL prove live active graph, generation, route-table, and activation identity through the backend's protected graph-serving readiness endpoint. A static health stub SHALL not pass.

#### Scenario: Fullstack web compilation is slow

- **WHEN** the API answers `/hello` correctly while the web page is still compiling
- **THEN** API command-to-response timing qualifies independently, and the record separately identifies web readiness

#### Scenario: Examples are disabled

- **WHEN** `--no-examples` produces no example route
- **THEN** the benchmark validates live graph-serving readiness and rejects liveness or static snapshot JSON as proof

### Requirement: Docker provisioning and fallback have separate correctness evidence

Required Docker services SHALL be healthy and safely adoptable before t0 in gated starts. Cold provisioning, installation, and edited-source fallback SHALL be recorded separately without the 1,000 ms gate. Every cold setup SHALL retain visible prerequisite progress and fail safely if required services cannot become healthy. Missing/stale/corrupt snapshots SHALL exercise full validation, and invalid edits SHALL never activate or displace the last-known-good generation.

#### Scenario: Cold Docker setup is required

- **WHEN** a generated jobs project needs images or services provisioned
- **THEN** setup time is reported separately and only a subsequent launch with verified healthy services is subject to the 1,000 ms gate

#### Scenario: Required service is unhealthy or its lease mismatches

- **WHEN** a prestarted service has wrong ownership/plan identity or fails health
- **THEN** development does not bypass reconciliation to claim readiness and the controlled sample is invalid or failed with explicit evidence

#### Scenario: Valid and invalid edits follow a passing restart

- **WHEN** source is edited first validly and then invalidly
- **THEN** full fallback activates only the valid current graph, the invalid candidate leaves it serving, and both fallback results are recorded separately from unchanged-start timing

### Requirement: Startup edge cases and implementation gates are executable

Implementation acceptance SHALL cover relocation after atomic creation, added/deleted files, helper/asset changes, config/dependency/tool changes, cache tampering, rapid edits, concurrent preparation, deferred loading, backend/inspector port conflicts, failed children, cancellation, streaming drain, shutdown, and delayed/failed inspector or telemetry including overflow/redaction/handoff. Every created or edited source file SHALL be reviewed against `$use-effect`, including version-matched Effect implementation/test/example checks, scoped lifetimes, injectable dependencies/test Layers, preserved typed failures/defects/interruption, and behavioral evidence. Focused tests, packed generator acceptance, `bun run prepush`, and strict OpenSpec validation SHALL have recorded passing outcomes before implementation completion.

#### Scenario: Support startup is deliberately delayed

- **WHEN** real packed lifecycle fixtures delay inspector and persistence beyond backend readiness
- **THEN** correct backend responses still pass independently, early records remain bounded/redacted, loss is explicit, and shutdown leaves no owned processes or readers

#### Scenario: Cache or source races are injected

- **WHEN** fixtures inject corruption, additions/deletions, dependency changes, or edits during validation/activation
- **THEN** stale or invalid source cannot activate and cleanup preserves the prior complete artifacts and generation

#### Scenario: Required reference evidence is unavailable

- **WHEN** hardware, prerequisites, native certification, or any required implementation gate cannot be exercised
- **THEN** the record identifies it as blocked or not run rather than passed, and the applicable capability is not promoted

### Requirement: Grouped layout compatibility has executable paired evidence

Acceptance SHALL compare equivalent flat/grouped fixtures across all supported descriptor kinds, explicit and inferred public/private identities, declared errors, generated context and HTTP/OpenAPI/client/event/job/channel/agent contracts, service dependencies, exposure, bindings, and deployment identities. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Source provenance and executable/build hashes SHALL be allowed to change; whole-graph byte equality across a source move SHALL NOT replace logical compatibility assertions. Within each final source state, deterministic and clean/incremental equality SHALL still hold. Offline deployment planning SHALL show no logical resource replacement caused solely by the grouping directory.

#### Scenario: Source-only move is compared

- **WHEN** paired fixtures differ only by service-directory movement and corresponding imports
- **THEN** logical contracts and durable/resource identities match, graph diff reports the source-only change without a breaking logical/deployment classification, and physical source locations remain correct

#### Scenario: Structural and import rejection matrix runs

- **WHEN** fixtures cover empty, flat, grouped, mixed, missing, duplicate, nested, case-colliding, traversal, and symlink shapes plus relative/alias/type-only/re-export/literal-dynamic imports
- **THEN** supported cases agree across compiler and tooling, forbidden cases fail consistently, and computed dynamic cases explicitly report analysis limits

### Requirement: Runtime and security behavior survives service movement

Grouped-layout acceptance SHALL execute representative database/auth, functions, events/tasks/jobs, realtime, agents/tools, cache/buckets, and HTTP/streaming flows using existing public configuration. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

It SHALL verify lazy acquisition, transactions and disposal, auth mounts/sessions/protection, function validation and errors, receiver-owned subscribers, durable IDs/bindings/schedules/retries, channel exposure/partitions/replay/presence, agent models/tools/streams/thread ownership, resource ownership, and stream completion/cancellation. Security evidence SHALL include cross-user and cross-tenant denial via HTTP, direct functions, tools, and channels. HTTP middleware policies SHALL be tested through the real server pipeline rather than a helper that omits declared middleware.

#### Scenario: Authorization parity is exercised

- **WHEN** paired applications process permitted and forbidden requests through their real HTTP server and direct/tool/channel paths
- **THEN** the same requests succeed or fail for the same policy reasons, and no internal channel, job, or agent becomes externally accessible because it moved

#### Scenario: Accepted work and threads survive the move

- **WHEN** work or agent state is persisted before migration and recovered afterward under supported native providers
- **THEN** accepted work remains pinned and reachable under its original IDs, thread ownership remains enforced, schedules are not duplicated, and incompatible executable cohorts are rejected

### Requirement: Migration and development failure paths are demonstrated

Acceptance SHALL prove nonmutating previews, safe resolvable rewrites, unresolved-path reporting, destination/dirty-file/concurrent-edit conflicts, non-Git behavior, staged validation, injected publication/validation failures, restoration, receipt rollback, and no-op reruns. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

It SHALL include tooling paths, tests, entity files and database migration folders, seed/migration scripts, code-generation configuration, and documentation references. Watch/cache evidence SHALL cover moves, boundary changes, helper/config/environment edits, stale snapshots, last-known-good behavior, and preserved state/journals/observability.

#### Scenario: Migration fails after publication begins

- **WHEN** a failure is injected after the first owned source edit
- **THEN** recorded before/after evidence proves restoration of touched bytes and modes, preservation of unrelated files and persistent resources, and an actionable recovery record if automatic restoration cannot finish

#### Scenario: Incremental and clean builds are compared

- **WHEN** each relevant layout or imported support-file mutation is processed by watch and clean compilation
- **THEN** outputs and diagnostics agree for the same final source state and invalid candidates never replace the serving generation

### Requirement: Grouped distribution refreshes affected certification

Acceptance SHALL run packed CLI/generator and migrated flat applications outside the monorepo, verify
documented install/check/typecheck/test/build/start/dev flows, and refresh readiness evidence
invalidated by package, template, or tool changes. All remaining normative obligations below SHALL
also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Maintained minimal, API, agent, fullstack and tasks templates SHALL receive candidate coverage, and
public creation SHALL offer all of them. Every measured combination SHALL retain 20 fresh and 20
restart measurements from literal `dev` to the correct complete public response, with exact
identities, clean shutdown, the 30-second functional deadline, and all attempts. Reports SHALL
distinguish functional readiness from strict one-second performance on the recorded host; shared-host
timing failure alone SHALL NOT block release admission. Unavailable required evidence SHALL be
recorded as blocked or not run, never passed; no combination SHALL be reported as tested using source
inspection or snapshots alone.

#### Scenario: Template digest changes

- **WHEN** grouped template changes invalidate existing creation evidence
- **THEN** affected evidence is refreshed in CI for the exact package, tool and template identity
  before release, and the default minimal gate remains mandatory

#### Scenario: Fullstack candidate is valid but uncertified

- **WHEN** candidate fullstack tests pass without current functional readiness evidence
- **THEN** backend layout correctness is recorded separately, creation offers fullstack with an
  untested warning, and `--strict` rejects it

### Requirement: Every changed authored file receives use-effect review

Each implementation phase and final acceptance SHALL account for every added, edited, or moved authored file and review it through EOF against the complete `use-effect` skill, its binding references and prerequisites, and applicable repository instructions. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Coverage SHALL include supporting files outside the primary implementation roots, hidden/ignored authored files, tests, type/schema companions, template source, documentation snippets, and skill guidance. Generated output, dependencies, binaries, and vendor code SHALL be explicitly excluded from authored-source review and validated through their relevant generation/behavior checks. Selected Effect patterns SHALL have implementation/test/example evidence from the read-only reference checkout and installed-version compatibility checks, with unavailable evidence disclosed.

Applicable runtime acceptance SHALL verify real service composition, live/test substitutability, E/R contracts, typed recovery, defects/interruption, lifetime ownership, concurrency bounds, and standalone instrumentation. Applicable source review SHALL enforce the skill's formatted 200-physical-line file limit, function bodies below 50 code lines, precise types, headers, TSDoc, checked examples, and companion placement. Review SHALL record responsibility-based treatment of pure helpers, public descriptors, UI, and non-runtime files without manufacturing Effect imports or changing public authoring APIs. Findings SHALL be resolved and invalidated checks rerun before phase or final completion.

#### Scenario: A supporting file changes late

- **WHEN** a fix adds, edits, or moves an authored file after its phase review
- **THEN** final acceptance includes the new file state in review and reruns affected checks instead of relying on earlier approval of different content

#### Scenario: Effect imports exist but behavior is unverified

- **WHEN** a changed workflow imports Effect or declares a Service but lacks applicable E/R, cleanup, recovery, or instrumentation evidence
- **THEN** its review remains incomplete and import presence or a completed planning checkbox cannot establish compliance

#### Scenario: A file requires no runtime Effect implementation

- **WHEN** a reviewed file is a pure leaf, public RELKIT descriptor, type/schema companion, React presentation module, or Markdown/skill guidance
- **THEN** review records the applicable checks and preserved boundary without inventing unrelated runtime abstractions or exempting its actual source/type/documentation obligations

#### Scenario: Lean-install or standalone-inspector stage is reviewed

- **WHEN** either stage reaches its gate
- **THEN** every changed authored file, including moved and supporting code, receives the existing use-effect review with version/source evidence and applicable behavior checks before stage acceptance

### Requirement: Skill update acceptance is part of layout completion

Acceptance SHALL reconcile the repository skill/agent-guidance inventory with updated or justified unchanged files, validate affected frontmatter and links, check executable snippets, and exercise applicable grouped creation, flat addition, and migration/rollback instructions. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Stale unlabeled layout advice, unsupported advertised create options, unresolved references, or an omitted affected skill asset SHALL prevent completion. Skill prose alone SHALL NOT establish implementation or per-file Effect compliance.

#### Scenario: Framework tests pass but skill guidance is stale

- **WHEN** grouped compiler/runtime tests pass while an affected repository skill still directs all applications to flat roots or creates a mixed layout
- **THEN** the change remains incomplete until guidance and its instruction-flow validation are corrected

### Requirement: Consumer footprint evidence is reproducible and separate

Baseline and final measurements SHALL use actual packed external consumers, separately reporting creator-before-install, minimal/API development, production-only server, generic server client, agent/integrations and optional inspector. Installation, evaluated JavaScript, declarations and production artifacts SHALL have independent evidence.

#### Scenario: Measurement is recorded

- **WHEN** baseline or candidate footprint is measured
- **THEN** evidence includes package versions, physical instances, compressed bytes, logical/physical unpacked size where measurable, native artifacts, cold/warm observations, OS/architecture, package-manager versions and cache conditions, retaining failed/noisy attempts without double-counting shared dependencies

### Requirement: Packed isolation covers supported resolution layouts

Acceptance SHALL use controlled candidate artifacts outside the workspace across pinned Bun normal/isolated, npm and pnpm installations and supported bunx/npx creation. Hidden hoisting, workspace links/specifiers, checkout paths and unrelated registry or published-version fallback SHALL fail the gate.

#### Scenario: Workspace passes but consumer fails

- **WHEN** strict declarations or selected feature startup require an undeclared workspace dependency
- **THEN** acceptance fails despite source tests passing

### Requirement: Stage one closes before standalone implementation

Stage 1 SHALL pass functional/isolation checks, record measurements, reconcile release metadata/changesets/docs/examples/skills and enumerate its only remaining CLI legacy-inspector paths before Stage 2 begins. Final forbidden assertions SHALL remain visible rather than weakened.

#### Scenario: Mixed selected capabilities run

- **WHEN** cache+realtime, jobs+auth and agents+tools packed fixtures execute
- **THEN** selected semantics pass without duplicate registration or unrelated SDK requirements

#### Scenario: Stage one retains a non-inspector violation

- **WHEN** any final-policy violation is outside an exact allowed CLI legacy-inspector path
- **THEN** the Stage 1 gate stays incomplete

### Requirement: Review-focus failure classes have executable evidence

Acceptance SHALL exercise stale selected dependencies versus unused peers; disabled/production inspection versus core endpoints; committed replay versus legitimate revisions; restart/multiple-session Docker discovery; and relocated production-only native artifacts. Planning prose or unit-only claims SHALL NOT substitute for their owning boundary tests.

#### Scenario: Dependency disappears after preparation

- **WHEN** a selected SDK is removed but an unused capability also has a missing peer
- **THEN** stale selected startup fails before readiness and the unused capability is not falsely required

#### Scenario: Inspection is absent or forcibly enabled in production

- **WHEN** core readiness, client identity, jobs, realtime and RPC run with inspection disabled or production override attempts
- **THEN** required core behavior passes and rich inspection remains absent in production

#### Scenario: Replay and revision failures are injected

- **WHEN** storage commits but loses its acknowledgement and the same span later receives another revision
- **THEN** replay creates no duplicate committed envelope and the later update is retained

#### Scenario: Docker discovery rotates with multiple sessions

- **WHEN** the backend restarts and two compatible sessions are discoverable
- **THEN** directory-mounted credentials refresh, stale sessions fail, explicit selection is required and no foreign descriptor is removed

#### Scenario: Production closure moves outside the checkout

- **WHEN** the artifact is relocated with only production dependencies
- **THEN** JavaScript startup, selected native modules/workers, readiness and shutdown pass without CLI/compiler/tool fallback

### Requirement: Final isolation is a hard dependency gate

Stage 2 SHALL remove all temporary exceptions and reject unselected frontend, deployment, agent, auth/database, DuckDB, MCP, AG-UI and Scalar stacks in minimal/API consumers and runtime output. Numeric size/count budgets SHALL derive from measured results; noisy timing SHALL remain explained evidence without invented reduction promises.

#### Scenario: Final footprint is compared

- **WHEN** candidate and baseline use matching fixtures and measurement conditions
- **THEN** creator/development/production/inspector costs are reported separately and forbidden families hard-fail even if total size decreased

### Requirement: Final acceptance requires actual required environments

Required browser, Docker, native, scaffold, focused consumer and lifecycle checks SHALL execute with recorded commands/results before final acceptance. Skipped or blocked required checks SHALL remain incomplete. Local checks, hosted CI, publication and registry-consumer proof SHALL be distinguished; cloud spend and publication require separate authorization.

#### Scenario: Resource or prerequisite is unavailable

- **WHEN** a required environment cannot run safely
- **THEN** evidence records the exact limit, preserves prior failures and does not mark acceptance passed or start unapproved paid work

### Requirement: Existing readiness and state guarantees survive isolation

The active release-readiness functional/performance distinction, existing creation certification, durable semantics, state/history and explicitly selected frontend behavior SHALL remain intact. Dependency reduction SHALL NOT waive affected functional tests or rewrite historical evidence.

#### Scenario: Functional readiness passes but performance misses

- **WHEN** a measured start satisfies functional requirements but fails existing strict one-second performance certification
- **THEN** reports preserve both outcomes independently without inventing new timing thresholds or hiding the failed sample

### Requirement: Nightly creation canary

A nightly CI job SHALL create every template with the published creator on the latest Bun and Node
releases, run its dev and test commands, and open or update an issue when any of them fails. The canary
SHALL also run on pull requests that change creation, templates or the canary itself, using the
creator packed from the pull request, and SHALL NOT open issues from those runs.

#### Scenario: New Bun release breaks creation

- **WHEN** a new Bun release breaks creation of any template
- **THEN** the next nightly run fails and opens or updates an issue that names the template and the
  Bun version

#### Scenario: A pull request changes creation

- **WHEN** a pull request changes the creator, a template or the canary workflow
- **THEN** the canary runs every template with the creator packed from that pull request, and a
  failure blocks the pull request

### Requirement: Plan verification matrices join release readiness

Release readiness SHALL include the Tier 1 runtime matrix, the TypeScript 5.9 and 7 matrix, the
development-loop benchmarks, the image test, and the agent
evaluations.

#### Scenario: A matrix job fails

- **WHEN** any of those jobs fails for a release candidate
- **THEN** release readiness fails and names the job

### Requirement: Node acceptance covers the commands a project uses

The Node creation acceptance run SHALL, without Bun installed, add a database, migrate it from an environment file, run `check`, start the Inspector until it listens, and run `start` without a build expecting the coded diagnostic.

#### Scenario: Node acceptance on a pull request

- **WHEN** the Node acceptance job runs
- **THEN** each of those commands is exercised and a failure of any fails the job

### Requirement: Real-application audit before release

A change that claims a finding of the real-application audit fixed SHALL be verified by re-running the request harness and the Inspector page walk against packages packed from the change, under an npm install and a Bun install. A contract row that the change leaves failing by decision SHALL be accepted only when the documentation states the behaviour the row observes, and the harness's expectations SHALL NOT be edited to make a row pass.

#### Scenario: Re-audit of packed candidates

- **WHEN** the harness and the walk run against the packed candidates
- **THEN** every baseline failure is passing or recorded as by design with its diagnostic, and no new failure appears

#### Scenario: A contract row remains by decision

- **WHEN** a row that compares the served answers with the OpenAPI document still fails after the change
- **THEN** the change's report names the documentation that states the behaviour and proposes the change to the harness's expectation

### Requirement: The test application honours its context option

`createTestApplication` SHALL give handlers the fields passed as `context`, with the meaning the option has in `createTestRuntime`.

#### Scenario: A handler reads a replaced context field

- **WHEN** a test passes `context` to `createTestApplication` and invokes a function that reads one of its fields
- **THEN** the function reads the value the test passed

### Requirement: The database replacement has layered evidence

Verification of the database module SHALL cover its runtime behaviour on every Tier 1 runtime, its types on
TypeScript 5.9 and 7, its telemetry, its migrations, Better Auth, and the three repository samples with their
data and applied history unchanged. It SHALL need no cloud credential and no paid call.

#### Scenario: Runtime and type suites

- **WHEN** the `examples/data-model` tests run on Bun, Node 22 and Node 24, on SQLite, Postgres, MySQL and MongoDB, and the
  type tests for relations, added and replaced methods of `extend`, and the `connection` name run on TypeScript 5.9 and 7
- **THEN** all pass

#### Scenario: Telemetry and migrations

- **WHEN** the synthetic-secret test, the existing Inspector database-call tests and the migration tests run
- **THEN** the secret reaches no record, the Inspector tests pass unchanged, and a schema that Drizzle created
  is adopted without a change

#### Scenario: Better Auth

- **WHEN** sign-up, sign-in and session run with the organization plugin
- **THEN** each works on Bun and on Node

#### Scenario: A sample is converted

- **WHEN** a repository sample is rewritten to entities and its database is adopted
- **THEN** its rows and its applied log are unchanged, `relkit db migrate status --check` passes, and
  `relkit check`, the type check and a fresh `relkit dev --prepare` pass

#### Scenario: The removal is complete

- **WHEN** the repository is searched after the removal
- **THEN** no package, template, skill, script or docs page mentions Drizzle outside the historical records:
  `CHANGELOG.md`, `RELEASE_NOTES.md`, `docs/records`, `docs/reviews`, `docs/evidence`, `docs/briefs`,
  `docs/superpowers`, the evidence under `tests/jobs` and `tests/agent-evals`, and archived specs

### Requirement: Every Core database runs in CI and every night

CI SHALL run the tests of each Core database and of vector search on Bun, Node 22 and Node 24, on pull
requests whose paths need them and every night. It SHALL use images pinned by digest: Postgres with pgvector,
MySQL 8.4, a MongoDB single-node replica set, and MongoDB with `mongot`. The CI scope table and the maturity
scripts SHALL name these jobs and tests.

#### Scenario: A change to the MySQL package

- **WHEN** a pull request changes `integrations/packages/mysql/`
- **THEN** CI runs the MySQL job and the jobs its scope row names

#### Scenario: The nightly run

- **WHEN** the nightly workflow runs
- **THEN** the SQLite, Postgres, MySQL, MongoDB and vector suites pass on Bun, Node 22 and Node 24

#### Scenario: A Core database has no nightly test

- **WHEN** the maturity coverage check runs and a Core database lacks a test on one Tier 1 runtime
- **THEN** the check fails and names the database and the runtime

### Requirement: Changed TypeScript passes the traits check

A change that edits TypeScript SHALL check every changed TypeScript file in its final state against the
repository's traits, in addition to the `use-effect` review, and SHALL resolve every finding or record
why it does not apply.

#### Scenario: A file changes after its check

- **WHEN** a fix edits a TypeScript file after it passed the traits check
- **THEN** the check runs again on the new content before the task is marked done

#### Scenario: A trait and existing code disagree

- **WHEN** a trait asks for something the nearest `AGENTS.md` or an established RelKit convention forbids
- **THEN** the nearest `AGENTS.md` decides, and the disagreement is recorded in the change

### Requirement: Each phase has an independent Effect review

Each implementation phase SHALL be reviewed against the `use-effect` skill and the traits by a reviewer
that did not write the phase's code. A phase SHALL NOT be marked complete while that reviewer has an
open finding.

#### Scenario: A phase is finished

- **WHEN** the last implementation task of a phase is done
- **THEN** the reviewer reads the phase's whole diff, reports each finding with its rule, file and line,
  and the phase is complete only after the findings are fixed and the reviewer has read the new diff

#### Scenario: The author reviews its own work

- **WHEN** the session that wrote a phase's code also reports the Effect review as passed
- **THEN** the review does not count and the phase stays open

### Requirement: The Effect reviewer is a defined agent

The repository SHALL define the Effect reviewer as an agent whose instructions load the `use-effect`
skill and forbid it to edit files, and the working guide for agents SHALL name the traits and the
reviewer.

#### Scenario: A contributor looks for the rule

- **WHEN** a contributor reads the working guide's section on Effect work
- **THEN** it names the traits directory, the traits check and the reviewer agent
