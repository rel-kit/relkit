## Purpose

Provides one searchable, generated, executable source of truth that teaches developers how to create, use, inspect, test, and operate every public RELKIT capability.

## Requirements

### Requirement: Searchable documentation application

RELKIT SHALL provide a buildable documentation application with keyboard-accessible search across conceptual guides, generated API reference, CLI reference, migration guidance, and troubleshooting content.

#### Scenario: Developer searches for route uploads

- **WHEN** a developer searches the documentation for upload or multipart behavior
- **THEN** results link to the route guide, schema/API reference, and an executable example covering limits and validation

### Requirement: Complete task-oriented guides

Documentation SHALL cover project creation, application/configuration, every public descriptor and runtime feature, all HTTP methods and segment/input forms, middleware, rate limiting, events/jobs, resources, tools/agents, CLI commands, local development, testing, observability, deployment, and troubleshooting without describing planned behavior as implemented.

#### Scenario: Developer follows a feature guide

- **WHEN** a developer follows any documented public feature from a clean generated project
- **THEN** the imports, types, commands, runtime behavior, failure modes, and verification steps match the released implementation

### Requirement: Generated public API reference

Application-facing exports SHALL produce deterministic API reference pages from rich TypeScript documentation containing descriptions, categories, version metadata, examples, links, and important constraints; internal and generated implementation exports SHALL be excluded.

#### Scenario: Public export lacks documentation

- **WHEN** an application-facing export lacks required description, category, version, or executable example metadata
- **THEN** documentation verification identifies the export and fails

### Requirement: CLI reference shares command metadata

The CLI reference SHALL be generated from the same command tree that renders terminal help, including nested commands, flags, defaults, examples, environment variables, exit behavior, and machine-output guarantees.

#### Scenario: CLI option changes

- **WHEN** an option is added, removed, or renamed in the command tree
- **THEN** regenerated CLI pages and help output change together and stale reference output is rejected

### Requirement: Executable canonical examples

Documentation SHALL point to a canonical commerce workspace example that exercises every public feature, and critical snippets SHALL be type-checked or executed rather than maintained as unverified copies.

#### Scenario: Example behavior drifts

- **WHEN** an API change breaks a documented snippet or canonical example flow
- **THEN** the owning example/documentation check fails before release

### Requirement: AI-readable documentation output

The documentation build SHALL expose concise and full plain-text indexes generated from the same released sources without secrets, internal implementation details, or conflicting API descriptions.

#### Scenario: AI-readable index is requested

- **WHEN** a client loads `/llms.txt` or `/llms-full.txt`
- **THEN** it receives current navigable public documentation derived from the same source as the site

### Requirement: Domain service migration is documented and executable

Documentation SHALL teach grouped service-first layout, continued valid flat-layout support, generic and specialized service APIs, service-aligned routes, public/internal Inspector behavior, and a complete migration from removed layer-first, middleware, data-model, and Better Auth adapter forms. The optional flat-to-grouped migration SHALL be documented separately from those breaking API migrations, with executable preview, apply, validation, no-op, conflict, and rollback examples. Archived OpenSpec changes SHALL remain historical rather than being rewritten to imply grouped layout was previously supported.

#### Scenario: Existing application is migrated

- **WHEN** a developer follows the breaking-change migration guide
- **THEN** its imports, directory moves, service facade, database/auth setup, checks, and runtime behavior match the released APIs and canonical examples

#### Scenario: Valid flat application adopts grouping

- **WHEN** a developer follows the flat-to-grouped guide
- **THEN** the guide explains that migration is optional, demonstrates stopping development and previewing edits, identifies manual blockers, and verifies unchanged identities and persistent resources after apply or rollback

### Requirement: Documentation teaches event functions and explicit publication

Documentation and generated API references SHALL describe `defineEvent`, `defineFunction.publishes`, `defineEventFunction`, exact event IDs, narrowed publisher context, independent delivery, and event trigger context, and SHALL contain no supported `onEvent`, selector, or `dependencies.events` guidance.

#### Scenario: Event guides are generated

- **WHEN** documentation generation completes
- **THEN** the event and listener guides use executable repository examples of publishers and event functions and preserve asynchronous receipt/fan-out semantics

### Requirement: Documentation teaches telemetry and Inspector together

Observability and Inspector guides SHALL explain redaction, bounded capture, independent history ownership, enable/install/run separation, external sampling, concurrent Sentry/OTLP exporters and CloudWatch host routing. They SHALL disclose loss before connection, gaps and incomplete history without promising persistence when no tool runs.

#### Scenario: Export sampling is configured

- **WHEN** a reader lowers the external trace sample rate
- **THEN** the guide states and demonstrates that retained Inspector logs and traces remain available independently of sampling when the tool stores them, with buffer/overflow/absence limits disclosed

### Requirement: Landing page presents local-to-cloud integrations

The landing page SHALL reuse its component and visual system while leading with the agreed
positioning sentence, an executable example, the Inspector and `relkit mcp`, and the path from local
development to a Docker image, with links to the Why RelKit page and the guides.

#### Scenario: New developer evaluates RelKit

- **WHEN** the landing page is rendered on desktop or narrow viewport
- **THEN** the developer sees the positioning sentence, the local-to-Docker path and links to Why
  RelKit and the guides, without encountering removed APIs

### Requirement: Generated reference inputs match the new APIs

Public source JSDoc, CLI help metadata, guide and feature catalogs, canonical examples, templates, repository documentation, search output, and AI-readable documentation SHALL use the same `defineApp` and integration contract; generated navigation and API/CLI reference pages SHALL not be hand-edited.

#### Scenario: Documentation is generated and checked

- **WHEN** documentation generation, reference checks, link/search tests, and the site build run
- **THEN** no active page, landing snippet, catalog entry, or generated reference contains the removed provider APIs

### Requirement: TJ-039 Docs and scaffold parity

Documentation, generated reference and scaffold examples MUST match the implemented API and feature matrix.

#### Scenario: Docs and scaffold parity

- **WHEN** a fresh packed application follows the documented quickstart and copied examples
- **THEN** all commands, exports, names and schemas match generated declarations and execute without unpublished dependencies

### Requirement: Task and jobs documentation is complete and generated from executable sources

Documentation SHALL cover the full page set and example matrix in this change's design section 17: vocabulary, quickstart, tasks, bindings/names, duration/sleep, execution policy, retry/idempotency, client/controllers/React/SSR, progress/streams, security, schedules, Inspector, Docker, deployment, testing, migration, troubleshooting and three provider guides/comparison. Existing function/service/event/agent/graph/realtime/client/config/CLI/deploy pages SHALL cross-link accurate semantics. API and CLI reference SHALL regenerate from exports and examples, with navigation/search/links and legacy redirects validated.

#### Scenario: Old jobs URL is visited

- **WHEN** a reader follows a previous define/enqueue/first-job/retries/idempotency/schedules link
- **THEN** the destination identifies legacy migration or the new task contract instead of silently teaching function-target jobs

#### Scenario: Copied example needs a helper

- **WHEN** documentation demonstrates an idempotent mail/export helper
- **THEN** the complete simulated helper exists in its authoritative executable fixture rather than as a nonexistent framework export

#### Scenario: React example triggers and recovers work

- **WHEN** a user runs the documented React export example
- **THEN** it retains the accepted runId and original request/key, observes the selected run, handles unknown outcomes without fresh-key resubmission, and creates no IDs or live connections during server rendering

### Requirement: Application placement reference distinguishes rules from guidance

Documentation SHALL provide a complete application directory reference covering grouped generic and specialized services, Routes, Platform environment/configuration support, migrations, operational scripts, tests, environment examples, and framework-managed output. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

It SHALL distinguish compiler-enforced roots, ownership and boundaries from convention warnings and ordinary TypeScript organization. Policies, integration helpers, templates, agent models/middleware, schemas, and configuration fragments SHALL NOT be described as new automatic registration mechanisms. Optional directories SHALL be illustrated without requiring them in minimal generated projects.

#### Scenario: Developer locates an existing capability

- **WHEN** a developer consults the reference for database schema/models/overrides, auth plugins/hooks, events/jobs, realtime channels, agent tools/prompts/models, cache/buckets, or service-specific policies/templates
- **THEN** the reference places it beneath its owning service and links to its existing public contract without inventing an API or moving specialized service ownership into Platform

#### Scenario: Developer configures the environment

- **WHEN** a developer follows the Platform configuration and environment guide
- **THEN** it shows explicit composition from `relkit.config.ts`, distinguishes application environment contracts from binding references, documents actual dotenv loading and reserved `RELKIT_ENV`, and does not equate CLI environment selection with loading an example file

#### Scenario: Examples and generated guidance are verified

- **WHEN** documentation, source includes, CLI/API references, generated READMEs, canonical examples, and coding-agent guidance are checked
- **THEN** paths and commands agree with their selected application layout and current creation certification, including the unchanged fullstack wrapper, without hand-editing generated reference output

### Requirement: Repository skills match the implemented application layout

Repository-owned application, documentation, deployment, and structural-guidance skills SHALL be audited and updated where affected in the same implementation delivery as grouped layout. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Coverage SHALL include skill entrypoints, linked references, examples, bundled scripts/templates, agent instructions, and any distributed guidance copies. Instructions SHALL teach grouped defaults, preserve supported flat applications, describe optional safe migration, and match certified CLI choices. Historical flat examples SHALL be explicitly labeled. Generic unaffected skills SHALL have a recorded no-change disposition; globally installed and third-party skills SHALL NOT be rewritten as an implicit side effect.

#### Scenario: Application skill is followed after implementation

- **WHEN** a developer follows the updated application skill to create a supported application or add a service artifact to an existing flat application
- **THEN** new output uses grouped roots, existing flat output remains flat, and the instructions do not require unsupported CLI tuples or new public Effect authoring APIs

#### Scenario: Supporting skill asset contains a stale path

- **WHEN** a linked skill example, reference, template, script, or distributed copy still teaches the flat path as the only supported layout or references a removed source location
- **THEN** guidance validation fails until the authoritative source and affected copies are updated or the example is explicitly retained as compatible flat or historical guidance

#### Scenario: Migration instructions are followed

- **WHEN** the skill's documented preview, write, and rollback sequence is exercised on a fixture
- **THEN** commands match the implemented CLI, preview is nonmutating, and migration/rollback preserve logical identities and persistent resources

### Requirement: Application skills adapt to task intent

Application skills SHALL infer feature, bug, discussion, and mixed requests from context and extend the existing verification workflow. Explicit implementation requests SHALL authorize work after a short plan; further questions SHALL be limited to unresolved decisions materially affecting scope, security, cost, or destructive actions.

#### Scenario: Feature implementation is requested

- **WHEN** a user requests a new feature
- **THEN** the agent establishes the problem, scope, expected behavior, and acceptance criteria, resolves material missing decisions, and presents a short implementation and verification plan before editing
- **AND** it proceeds within the requested scope without a repetitive approval prompt

#### Scenario: A bug is reported

- **WHEN** a user requests a bug fix
- **THEN** the agent establishes expected versus actual behavior, attempts reproduction where possible, traces the affected execution path, distinguishes confirmed causes from hypotheses, and explains the fix and verification approach before editing
- **AND** an unavailable reproduction is reported as a limitation rather than presented as confirmed evidence

#### Scenario: Discussion is requested

- **WHEN** a user asks to discuss an approach without requesting implementation
- **THEN** the agent explains options, tradeoffs, and a recommendation without changing files

#### Scenario: A request combines discussion and implementation

- **WHEN** a request mixes task types
- **THEN** the agent separates the requested work and applies the relevant behavior to each part without requiring the user to classify it

### Requirement: Application onboarding resolves only missing decisions

Before scaffolding a new application, application skills SHALL establish the database engine and driver or an explicit no-database choice, and whether authentication is required. They SHALL ask unanswered choices together and reuse decisions already supplied or established in the project.

#### Scenario: Database and authentication are unspecified

- **WHEN** a new application request leaves both choices unresolved
- **THEN** the agent asks for database engine/driver or no database and authentication needs together before scaffolding

#### Scenario: Decisions are already known

- **WHEN** a user has specified the database and authentication choices or a project already establishes them
- **THEN** the agent reuses those choices without repeating onboarding questions

#### Scenario: A small change does not require onboarding

- **WHEN** the request is an unrelated bug fix or a small change in an established application
- **THEN** the agent does not restart database/authentication onboarding

#### Scenario: Authentication conflicts with the no-database choice

- **WHEN** the user requests no database and an authentication capability whose supported implementation needs persistence
- **THEN** the agent explains the conflict and resolves that choice before writing files, rather than silently adding a database or inventing unsupported auth behavior

#### Scenario: Agent onboarding uses existing CLI options

- **WHEN** the agent has established database and authentication choices for a new application
- **THEN** it uses supported create/add commands without inventing database/auth creation flags or changing the CLI's documented headless defaults

### Requirement: Optional modules require intentional selection

Application skills SHALL recommend only task-relevant optional modules, explain their benefit, and resolve necessary provider/configuration choices against the installed RELKIT version. They SHALL NOT silently add optional infrastructure or seek duplicate permission for capabilities the user explicitly requested.

#### Scenario: A useful optional capability is discovered

- **WHEN** realtime, agents, streaming, buckets, caching, events, or jobs would benefit the requested feature but were not requested
- **THEN** the agent briefly explains the concrete benefit and asks whether to include the relevant capability before expanding scope

#### Scenario: The capability was explicitly requested

- **WHEN** the user has requested order-status realtime updates
- **THEN** the agent resolves only missing provider/configuration decisions and verifies supported installed APIs without asking again whether realtime should be included

#### Scenario: A requested option is unavailable in the installed version

- **WHEN** the installed CLI or declarations do not support the selected module/provider option
- **THEN** the agent explains the limitation and supported alternatives before editing and does not invent an API or silently install different infrastructure

### Requirement: Application guidance defaults to backend resource contracts

Application guidance SHALL default to backend-only work and resource-specific endpoints with explicit contracts, validation, and applicable authorization. It SHALL preserve explicitly requested frontend functionality, intentional protocol handlers, service ownership, and route adapter placement.

#### Scenario: Backend resources are requested

- **WHEN** the user requests users and orders backend operations
- **THEN** the agent creates distinct resource endpoints instead of a public table dispatcher selected by an entity parameter
- **AND** it creates no unsolicited app.js, assets.css, frontend pages, demo interfaces, or frontend scaffolding

#### Scenario: Resource contracts are verified

- **WHEN** the agent exposes users and orders operations requiring authenticated access
- **THEN** acceptance checks each route's valid and invalid input behavior plus denied and allowed access, instead of treating distinct path names or auth-handler presence alone as sufficient

#### Scenario: Internal services and protocol handlers exist

- **WHEN** an application contains database tables, infrastructure-only services, or the authentication protocol handler
- **THEN** guidance does not require exposing every table or service and preserves the intentional auth handler
- **AND** shared internal implementation remains permitted without generic public table dispatch

#### Scenario: Frontend work is explicitly selected

- **WHEN** the user requests frontend work, selects fullstack functionality, or has existing frontend files
- **THEN** guidance respects the requested functionality and does not delete existing frontend work or disable it to enforce backend defaults

#### Scenario: Service and route files are authored

- **WHEN** the agent implements application behavior
- **THEN** service implementation stays beneath its owning service, new grouped projects use src/services/<name>, route adapters stay under src/routes, and the agent follows the current application layout

### Requirement: Migration guidance distinguishes history from machinery

Application guidance SHALL identify SQL migrations and required metadata as versioned application source owned by the database service, with one ordered history for a shared database. It SHALL teach the implemented generation and migration commands, explicit configuration, and RELKIT-owned execution without claiming scaffolding applies migrations.

#### Scenario: A database application is prepared

- **WHEN** a developer follows database or auth guidance
- **THEN** it places migration history alongside the owning database service, keeps that history outside ignored .relkit output, and explains environment setup, generation, review, and explicit application of migrations
- **AND** it does not split the shared database history across business services or copy reusable runner code into the application

### Requirement: Application completion is supported by behavior evidence

Application skills SHALL require focused verification after logical changes and complete affected-behavior verification before completion. Reports SHALL state what changed, what was verified and how, and failed, skipped, or blocked checks. A direct function test alone SHALL NOT establish HTTP-route or complete-flow correctness.

#### Scenario: HTTP bug verification completes

- **WHEN** a route bug is fixed
- **THEN** the agent reviews the diff, runs applicable checks, typechecking, build, unit/integration and existing relevant end-to-end tests, and replays the original failure through the HTTP route
- **AND** it reports any unavailable check or reproduction honestly

#### Scenario: Backend end-to-end coverage is needed

- **WHEN** a backend feature needs flow-level verification
- **THEN** the agent exercises backend/API behavior without creating an unsolicited frontend merely for testing

#### Scenario: Only partial checks pass

- **WHEN** code is written or unit tests pass but required runtime verification is blocked
- **THEN** the completion report identifies the remaining verification and does not claim fully verified delivery

### Requirement: Experimental development boundaries are explicit

Root contributor guidance SHALL state which features are Core and which are Labs, link the stability
policy, and state that the one pre-1.0 breaking release ships with a migration and a migration guide.
Repository samples SHALL be migrated with the same `relkit migrate` that users run, preserving sample
data and applied migration history.

#### Scenario: Sample migration paths change

- **WHEN** the breaking release updates a repository sample
- **THEN** `relkit migrate` updates the sample and its guidance without resetting its database or
  changing applied migration identifiers

#### Scenario: Contributor looks up maturity

- **WHEN** a contributor reads the root guidance
- **THEN** it links the maturity table and the stability policy

### Requirement: Distributed application workflow guidance stays synchronized

Affected repository-owned skill entrypoints, references, examples, template copies, and packaged guidance SHALL describe the same task workflow and implemented commands. Verification SHALL cover both distributed content and representative behavior scenarios; global and third-party skills SHALL NOT be implicitly modified.

#### Scenario: A packed template ships application guidance

- **WHEN** a maintained template is packaged
- **THEN** its skill and relevant references contain the updated workflow, resolve their links, and agree with installed commands and supported capabilities

#### Scenario: Behavioral acceptance is evaluated

- **WHEN** the workflow guidance is accepted
- **THEN** evidence includes representative feature, bug, discussion, onboarding, module-selection, and backend/endpoint scenarios rather than only keyword-presence assertions

### Requirement: Inspection guidance describes independent operation

Guides, CLI/config reference, templates, READMEs, examples and repository-owned distributed skills SHALL explain disabled defaults; bridge enablement; explicit tool installation/run; UI versus bridge addresses; tool runtimes; session selection; production exclusion; bounded capture and preserved history. No normal guide SHALL promise a bundled inspector from default dev.

#### Scenario: User follows lean and inspected examples

- **WHEN** a packed consumer follows the lean backend example then the explicitly inspected example
- **THEN** backend development works first without UI/store and inspection works only after the documented separate actions

### Requirement: Docker guidance is executable and credential safe

Docker guides SHALL cover local image build and version contract, Desktop/Linux host access and private networks, explicit reachable binding/target, restricted mounts, file credentials, directory-based discovery rotation and persistent project-owned history. Public availability SHALL be claimed only after authorized publication.

#### Scenario: Host app retains a loopback-only bridge

- **WHEN** a reader configures container access
- **THEN** guidance explains that a host alias alone is insufficient and supplies explicit binding, credential and network restrictions without broad mounts or command-line tokens

### Requirement: Distribution guidance follows authoritative producers

Affected source documentation, command metadata, examples, canonical skills and template copies SHALL agree with shared requirement metadata and package versions. API/CLI references and copied output SHALL regenerate through existing producers. Existing data and selected frontend examples SHALL remain intact.

#### Scenario: Regeneration runs after package ownership changes

- **WHEN** documentation, scaffold and release producers regenerate
- **THEN** outputs retain optional-peer metadata and selected imports, no umbrella dependency is restored and registered packages participate in normal checks without exemptions

### Requirement: Consistent positioning

The README, landing page, the npm descriptions of `relkit` and `create-relkit`, and the GitHub
repository description SHALL use the same positioning sentence.

#### Scenario: Description check

- **WHEN** the release check runs
- **THEN** it fails if any of those surfaces differs from the positioning sentence

### Requirement: Why RelKit page

The docs SHALL include a Why RelKit page with honest comparisons to Encore.ts, Motia, NestJS and Hono
with tRPC or oRPC, an FAQ, and a guide for migrating from Express or Hono.

#### Scenario: Developer compares frameworks

- **WHEN** a developer opens Why RelKit
- **THEN** each comparison states where RelKit is stronger and where the alternative is

### Requirement: Labs badges

Every docs page for a Labs feature SHALL show a Labs badge on the page and in the sidebar. A page for
a Core feature SHALL show none.

#### Scenario: AWS hosting guide

- **WHEN** the AWS hosting guide renders
- **THEN** it shows the Labs badge on the page and in the sidebar

#### Scenario: Realtime guide

- **WHEN** the realtime guide renders
- **THEN** it shows no Labs badge on the page or in the sidebar

### Requirement: Benchmarks and versioning pages

The docs SHALL publish the development-loop benchmarks page and the versioning and upgrades page.

#### Scenario: Versioning page

- **WHEN** a developer opens the versioning page
- **THEN** it states the stability policy and the 1.0 criteria

### Requirement: Curated API reference

The API reference SHALL lead each page with the most-used APIs and examples, and SHALL keep the
complete generated reference available.

#### Scenario: Jobs reference

- **WHEN** a developer opens the jobs reference
- **THEN** the commonly used APIs appear first with examples, followed by the complete reference

### Requirement: Check behavior is documented

The docs SHALL state that `relkit check` imports application modules and runs their top-level code,
and which side effects the check blocks.

#### Scenario: Developer reads how check works

- **WHEN** a developer reads the `check` page
- **THEN** it explains that top-level code runs and which side effects are blocked

### Requirement: Template skill covers deployment

The agent skill shipped with templates SHALL include the steps to build and run the Docker image.

#### Scenario: Agent deploys an app

- **WHEN** a coding agent reads the template skill
- **THEN** it finds `relkit docker`, the needed variables and the host needs

### Requirement: Authoring options are described where they are read

Every option that an editor lists for an authoring API SHALL have a one-line description in its type, and the generated API reference SHALL print an option type with its members, including the provider options of `defineApp`.

#### Scenario: Hovering an option

- **WHEN** a developer selects an option of `defineTask` in the editor's suggestion list
- **THEN** the editor shows its description

#### Scenario: Reading the API page

- **WHEN** a developer opens the `ServerConfig` entry of the application API page
- **THEN** the entry lists the members of the type

### Requirement: The roadmap states what shipped

The roadmap page SHALL list as planned only work that has not shipped, and SHALL give each listed
area the tier the maturity table gives it.

#### Scenario: A planned item ships

- **WHEN** a release ships an item the roadmap lists as planned
- **THEN** the item leaves the planned list in the same release

### Requirement: Documentation teaches one configuration for development and production

Task-oriented guides SHALL use executable canonical sources to explain `defineApp`, handler-visible environment values, binding-local named values, named entries and the `connection` prop, connected adapters, the generated development services, explicit test replacements, and missing-variable errors.

#### Scenario: Developer learns Redis

- **WHEN** a reader follows the local integration guide
- **THEN** it shows one config, `relkit docker`, `docker compose up -d`, and the same variable required in production

#### Scenario: Developer configures two cache servers

- **WHEN** a reader needs separate request and timeline caches
- **THEN** the guide uses two named `cache` entries and explains the `connection` prop separately from request-derived rate-limit keys

#### Scenario: Reader selects an integration

- **WHEN** a guide introduces a capability
- **THEN** it starts with actual packages, tested ranges and install sections from shared metadata, then executable standalone imports/configuration and missing/incompatible dependency guidance

### Requirement: Deployment and production guides

The docs SHALL include one deployment guide for the Docker image, and guides for jobs, realtime and testing.

#### Scenario: Newcomer follows the deployment guide

- **WHEN** a newcomer follows it from a new project
- **THEN** the image builds and runs with Postgres without steps missing from the guide

### Requirement: Agent skills teach the new configuration

The agent skill shipped with templates, its references and the canonical application skill SHALL teach the
`database`, `cache`, `storage` and `providers` entries, the `connection` prop, `relkit docker` and the
development services. No skill file SHALL name a removed key, function, command, package or deployment target.
The deployment skill SHALL teach the Docker image, and every skill SHALL apply to a path that exists.

#### Scenario: Agent adds a cache

- **WHEN** a coding agent reads the template skill to add a second cache
- **THEN** it finds a named `cache` entry, its variable names and `connection`, and no `docker()` or `profile`

#### Scenario: Agent reads the deployment skill

- **WHEN** a coding agent reads the deployment skill
- **THEN** it finds `relkit docker`, the image build and run steps and the host needs, and no AWS or Pulumi step

#### Scenario: The skills check runs after the removal

- **WHEN** the skills check runs after `integrations/packages/pulumi` is deleted
- **THEN** it passes, and the five templates ship identical skill files

### Requirement: Repository guides follow the removals

`AGENTS.md`, `README.md` and `CONTRIBUTING.md` SHALL NOT name a removed package, command, flag or deployment
target.

#### Scenario: Contributor reads the working guide

- **WHEN** a contributor reads `AGENTS.md` after the release
- **THEN** its topology table and commands name only packages, scripts and flags that exist

### Requirement: Database documentation teaches one module

The docs SHALL teach entities, the database service, queries, transactions, migrations, auth entities,
telemetry and testing from `relkit/database` only. The query page SHALL list RelKit's method names and SHALL
say that the contents of `where`, `orderBy` and `populate` are MikroORM's formats. Each Labs capability SHALL
have a guide before it moves to Core.

#### Scenario: A reader deploys

- **WHEN** a reader follows the deployment page
- **THEN** it says that writes of one invocation commit together, and to run `relkit db migrate up` from the
  image's build stage before the new image takes traffic

#### Scenario: A reader looks up a filter

- **WHEN** a reader opens the query page to find how to write `in` or `or`
- **THEN** the page shows one example and links MikroORM's filter reference

#### Scenario: A reader upgrades

- **WHEN** a reader opens the changelog entry of the release
- **THEN** it shows each removed Drizzle form beside its replacement, and the change in commit behaviour

#### Scenario: Removed names

- **WHEN** the docs are built after the removal
- **THEN** no page outside the changelog mentions Drizzle or drizzle-kit

### Requirement: Template skills teach the database module

The agent skill references shipped with templates SHALL describe entities, `defineDatabase`, the repository
methods, the migration commands and the test database, and SHALL NOT describe the Drizzle API.

#### Scenario: Agent adds a table

- **WHEN** a coding agent reads the template skill to add a table
- **THEN** it finds `defineEntity`, how to register it, and `relkit db migrate create` followed by
  `relkit db migrate up`

### Requirement: Skills teach the module's behaviour

The template skill, its references and the canonical application skill SHALL teach the single `extend`,
`Entity.schema`, `database.query`, pagination with `page` and `perPage`, and vector search. They SHALL say that
writes of one invocation commit together, that publishes follow the commit, and that a migration runs before
the server is ready. No skill file SHALL mention Drizzle.

#### Scenario: Agent adds a paged list

- **WHEN** a coding agent reads the template skill to add a paged list endpoint
- **THEN** it finds `page` and `perPage` on `findMany` and `Entity.schema.page`, and adds no client code for
  paging

#### Scenario: Agent publishes after a write

- **WHEN** a coding agent reads the template skill to write a row and publish an event
- **THEN** it learns that both follow one commit and that no `transaction` wrapper is needed

#### Scenario: Skill files after the removal

- **WHEN** the template and canonical skill files are searched after the removal
- **THEN** none mentions Drizzle, and the five templates ship identical skill files

### Requirement: Documentation sections follow the reader's task

The documentation SHALL show its authored pages in one Docs sidebar in reader order: the Getting started
group (Introduction, Quickstart, Installation, Project structure, Coding agents, then the Orders tutorial
as a nested group), then four sections, each a plain heading over collapsible groups: The basics, Digging
deeper, Develop and ship, and More. One page SHALL serve one reader goal.

#### Scenario: A reader looks for how to run an app

- **WHEN** a reader wants to start, test, inspect or deploy an application
- **THEN** the pages are under Develop and ship, and the capability pages link to them instead of repeating them

#### Scenario: A reader upgrades between releases

- **WHEN** a reader moves from one release to the next
- **THEN** the Upgrading group under More holds one Upgrade page for that release, newest first, with the breaking changes shown before and after

### Requirement: The Docs sidebar holds every page once

Only Getting started SHALL start open. An integration page SHALL sit under its topic, after the topic's
own pages; every testing page SHALL sit in the Testing group; the guides SHALL form one flat list. Every
authored page SHALL appear exactly once, with a label of at most three words. The header SHALL link Docs,
API reference, Blog and Changelog; the API reference and the changelog keep their own sidebars.

#### Scenario: A reader opens the docs

- **WHEN** a reader opens `/docs`
- **THEN** only Getting started is open, every other group is collapsed, and the group that holds a page opens when the reader lands on that page

#### Scenario: A page is missing from the sidebar

- **WHEN** an authored page appears in the sidebar twice or not at all
- **THEN** the docs tests fail and name the page

### Requirement: Sidebar groups open in place and are remembered

Every group SHALL open in place, in the same list, never as a separate sub-menu; its chevron SHALL point
down while closed and up while open. The sidebar SHALL remember, per browser tab, the groups a reader
opened or closed and its scroll position, and restore both before it paints; the current page's group
SHALL always be open.

#### Scenario: A reader opens a group and moves on

- **WHEN** a reader opens Routes by hand on `/docs`, opens a page in another group and goes back
- **THEN** Routes is still open, the list is where the reader left it, and a group the reader closed by hand stays closed unless it holds the current page

#### Scenario: A reader has JavaScript off

- **WHEN** a page loads without JavaScript
- **THEN** every group's rows are in the page, Getting started and the current page's group are open, and the others can be opened in place

### Requirement: Every page declares one page type

Every routed page outside the blog SHALL declare one `type` from the list `quickstart`, `tutorial`,
`how-to`, `concept`, `overview`, `reference`, `troubleshooting`, `upgrade`, `index` and `project`, and SHALL
follow that type's template. Pages SHALL have at least 20 lines unless they are index pages or carry a
recorded reason. A page SHALL show TypeScript through an include of a tested example, or mark the fence as
illustrative.

#### Scenario: A page has no or an unknown type

- **WHEN** a routed page omits `type` or uses a value outside the list
- **THEN** `bun run check` in `apps/docs` fails and names the page

#### Scenario: A page pastes an untested code block

- **WHEN** an authored page has a `ts` or `tsx` fence that is neither an include nor marked illustrative
- **THEN** `bun run check` in `apps/docs` fails and names the page

### Requirement: Pages lead with the answer

Every authored page SHALL follow the page shape in `apps/docs/CONTRIBUTING.md`: one line on what the page
does, then the code, options in a table, the result and at most five "Good to know" items. Code SHALL be the
lines that matter, taken from a tested file by a named region.

#### Scenario: A page shows part of a tested file

- **WHEN** a page includes `<file>#<region>` and the file marks that region in one or more parts
- **THEN** `bun run generate` copies only those lines, and `bun run check` in `apps/docs` fails when the copy is stale

### Requirement: Generated documentation outputs are not edited by hand

The sidebar, the API and CLI reference, the error pages, the shared snippets,
`llms.txt`, `llms-full.txt`, the per-page Markdown and the docs bundled in the `relkit` package SHALL be
generated from catalogs, source JSDoc, the command model, the diagnostics catalog and authored pages.
Verification SHALL fail when a generated output is stale or obsolete.

#### Scenario: A generated file is stale

- **WHEN** a catalog or source changes and `bun run generate` has not been run
- **THEN** `bun run generate:check` in `apps/docs` fails

### Requirement: Documentation serves coding agents

The documentation SHALL serve coding agents through an `llms.txt` that links only Markdown pages, a Markdown
twin of every page, the docs of the installed version inside the `relkit` package, an `AGENTS.md` block in
created applications that points at those docs, and the `relkit` app skill. These surfaces SHALL come from the
same sources as the site and SHALL NOT name individual pages that a rename could stale.

#### Scenario: An agent works in a created app

- **WHEN** an agent opens a freshly created application
- **THEN** `AGENTS.md` points it at `node_modules/relkit/docs`, which matches the installed version

### Requirement: New pages are scaffolded

A new page SHALL be created with `bun run docs:new <type> <path>` in `apps/docs`, which writes the page from
its template and registers it in the navigation catalog, the page inventory and the installation coverage so
that `bun run check` passes.

#### Scenario: An author adds a page

- **WHEN** an author runs `bun run docs:new how-to docs/build/cache/purge-a-key`
- **THEN** the page, its catalog entry, inventory row and installation coverage entry exist and `bun run check` passes

### Requirement: Documentation changes are reviewed by tier

Prose-only edits SHALL need passing checks and one reviewer. Changes to navigation, `redirects.json`,
generators and checks under `apps/docs/scripts`, page templates and new pages SHALL need a maintainer,
requested through `.github/CODEOWNERS`. Every docs pull request SHALL carry the `docs-writer` agent's review
checklist.

#### Scenario: A pull request changes a redirect

- **WHEN** a pull request changes `apps/docs/redirects.json`
- **THEN** the code owner is requested as a reviewer

### Requirement: The relkit-docs skill stays current

A pull request that changes `WRITING.md`, `apps/docs/CONTRIBUTING.md`, a page template or the docs pipeline
SHALL update the `relkit-docs` skill in the same pull request. A test SHALL fail when the skill or the
`docs-writer` agent names a path or a `bun run` script that no longer exists.

#### Scenario: The skill names a removed script

- **WHEN** the skill names a `bun run` script that is not in `package.json`
- **THEN** `tests/unit/docs-skill.test.ts` fails and names the script
