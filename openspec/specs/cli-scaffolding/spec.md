## Purpose

Defines deterministic RelKit command behavior and atomic project generation so a new developer can create, validate, run, inspect, build, and prepare deployment without manual wiring.

## Requirements

### Requirement: Stable RelKit CLI contract

The `relkit` CLI SHALL provide command-local and nested help, examples, generated shell completions, deterministic exit codes, human and `--json` output, and commands for development, checking, building, starting, graph print/check/diff, environment operations, doctor, project creation, and deployment delegation.

#### Scenario: Nested help is requested

- **WHEN** a user runs `relkit create --help` or help for a deeper command such as `relkit graph diff`
- **THEN** output contains that command's usage, flags, examples, and subcommands without unrelated root-only help

#### Scenario: Check fails semantically

- **WHEN** `relkit check` encounters compiler errors
- **THEN** it emits structured diagnostics, exits non-zero, and does not leave an activatable generated manifest

#### Scenario: JSON mode is requested

- **WHEN** a supported command runs with `--json`
- **THEN** stdout contains stable machine-readable output and progress/logging does not corrupt it

#### Scenario: Non-interactive output is used

- **WHEN** output is redirected, CI is active, or JSON mode is requested
- **THEN** animated/color-rich progress is disabled while diagnostics and exit semantics remain unchanged

### Requirement: Environment commands are secret-safe

`relkit env check`, `example`, `explain`, and `list` SHALL validate the active contract, generate deterministic examples, explain metadata, and report names/status without revealing secrets or overwriting edited files unless explicitly requested.

#### Scenario: Example file exists

- **WHEN** `relkit env example` is run without `--write` against an edited `.env.example`
- **THEN** it reports deterministic proposed content without overwriting the file

#### Scenario: Secret is explained

- **WHEN** `relkit env explain OPENAI_API_KEY` runs
- **THEN** it prints type, requirements, default presence, sensitivity, and description but not a resolved value

### Requirement: Supported non-interactive options

The generator SHALL resolve template `minimal|api|agent|fullstack|tasks`, install, Git, examples,
`AGENTS.md` (`--agents`/`--no-agents`), directory, empty-directory override, package manager, `--strict`
and JSON flags, and SHALL expose no
persistence, identity, jobs, cloud or deployment flags. `--jobs` and its Docker choices SHALL NOT
exist; a job service is added after creation with `relkit add`. `--cloud` and `--deploy` SHALL NOT
exist; the Docker image comes from `relkit docker`. Every valid combination SHALL be offered. A
combination without current CI readiness evidence for the running tool and runtime SHALL produce a
coded warning and continue, or, with `--strict`, SHALL be rejected before any file is written.

#### Scenario: Agent template without install is selected

- **WHEN** a caller uses `--template agent --no-install --json`
- **THEN** deterministic files are generated, installation is skipped, and the machine-readable
  result reports installation, checking and development next steps

#### Scenario: A removed jobs choice is passed

- **WHEN** a caller passes `--jobs inngest-docker`, `--jobs effect-mq-docker` or `--jobs trigger-docker`
- **THEN** creation stops with a usage error before any file is written

#### Scenario: A removed cloud or deploy option is passed

- **WHEN** a caller passes `--cloud` or `--deploy` with any value
- **THEN** creation stops with an unknown-option usage error before any file is written

#### Scenario: A combination misses the readiness gate

- **WHEN** a valid combination has failed, missing or stale CI readiness evidence for the running
  Bun or Node version
- **THEN** creation continues and prints a coded warning that names the combination and links to its
  docs page

#### Scenario: Strict mode refuses an untested combination

- **WHEN** `--strict` is set and the requested combination is untested
- **THEN** creation stops before writing any file, with a coded error that lists the tested
  combinations

#### Scenario: Interactive partial choices would permit a rejected tuple

- **WHEN** the developer has made some runtime-affecting choices interactively
- **THEN** later choices still offer every valid combination and mark untested ones, and only
  `--strict` limits them to tested combinations

#### Scenario: Default combination fails in CI

- **WHEN** the default minimal combination fails release readiness on any Tier 1 runtime
- **THEN** the release is blocked

### Requirement: Atomic destination creation

The generator SHALL validate package name/path, refuse a non-empty destination unless explicitly permitted, stage generation in a temporary sibling, perform requested install/Git and, after authorized installation, invoke the installed project CLI for doctor/check before final rename, and leave the destination unchanged on any pre-rename failure. Installed creation SHALL prepare a validated development snapshot from the successful check before rename. The snapshot SHALL remain usable after rename without rechecking unchanged source or retaining staging-directory paths. Installation-skipped creation SHALL report that preparation is pending and provide the documented post-install workflow.

#### Scenario: Project check fails during generation

- **WHEN** a staged template cannot pass its required validation
- **THEN** generation exits non-zero, removes or reports the temporary directory safely, and leaves no partial destination

#### Scenario: Non-empty destination is supplied

- **WHEN** the destination contains files and no explicit empty-directory override is valid
- **THEN** the generator refuses before modifying either existing files or package state

#### Scenario: Preparation fails or is cancelled

- **WHEN** installed creation cannot publish its valid portable snapshot before rename
- **THEN** the operation fails or reports cancellation after owned cleanup and leaves the destination unchanged

#### Scenario: Staged project becomes its final destination

- **WHEN** installed creation atomically renames the successfully prepared project
- **THEN** the first `bun dev` serves the correct backend response using the relocated snapshot without another full check or startup bundle

#### Scenario: Creation skips installation

- **WHEN** --no-install is selected
- **THEN** the creator performs only supported rendering and filesystem transaction work, fetches no compiler, executes no generated application code and reports preparation pending

### Requirement: First-run workflow works as printed

After default generation, printed cd and bun dev commands SHALL serve the example GET /hello route and support documented test/check/build commands without starting an inspector UI or storage. OpenAPI SHALL remain available independently; API reference requires explicit selection. Backend Ready SHALL mean activated serving behavior. Explicit fullstack SHALL preserve its independent Next web workflow without repeating the validated backend check.

#### Scenario: New developer follows output

- **WHEN** the printed next commands are executed on a supported clean environment
- **THEN** the route returns the complete expected greeting within the functional deadline, is inspectable only after explicitly enabling and separately running inspection, and generated test/check/build scripts pass; the one-second performance target is evaluated separately on the recorded measurement host

#### Scenario: Inspector starts late

- **WHEN** an independently invoked inspector is still initializing after backend activation
- **THEN** the backend route is already callable and the standalone tool identifies its own startup without claiming its URL is ready

#### Scenario: Fullstack is created

- **WHEN** the developer runs the printed fullstack `bun dev` command
- **THEN** API `/hello` satisfies backend readiness independently of web-page compilation and the output distinguishes API and web readiness

### Requirement: Doctor reports prerequisites safely

`relkit doctor` SHALL check supported Bun/TypeScript/package versions, Pulumi availability when enabled, AWS credential visibility without printing credentials, writable state directories, selected ports, config/app validity, and frozen-lock consistency.

#### Scenario: AWS credentials are missing

- **WHEN** deployment is enabled but credentials are not visible
- **THEN** doctor reports the missing prerequisite without printing any credential-like environment value

#### Scenario: Inspector tool is not requested

- **WHEN** doctor checks an ordinary backend workflow
- **THEN** unused inspector runtime prerequisites and UI ports are not checked

### Requirement: Packed-artifact generator acceptance

Generator acceptance SHALL execute the packed package rather than workspace-linked source and SHALL prove generated projects install frozen, check, typecheck, test, build, start, serve the example route, verify core graph-serving readiness and expose rich graph inspection only when explicitly enabled, shut down, and contain deterministic files.

#### Scenario: Release candidate generator is packed

- **WHEN** the smoke suite invokes its tarball from a temporary parent directory
- **THEN** all selected option combinations pass the documented project commands without workspace resolution

### Requirement: Fixed project conventions and port precedence

CLI operations SHALL use fixed application/source/generated conventions and preserve application port precedence. Inspector bridge connection configuration SHALL be separate from standalone UI port selection; obsolete inspector.port SHALL be rejected. UI port defaults to 3210, while bridge defaults are 127.0.0.1 and port 0.

#### Scenario: Every application port source is present

- **WHEN** `--port`, `PORT`, `server.port`, and the default are available
- **THEN** the CLI uses `--port`

#### Scenario: Inspector environment override is present

- **WHEN** legacy `RELKIT_INSPECTOR_PORT` is set during ordinary backend development
- **THEN** it does not start a UI or reinterpret bridge configuration; documented standalone UI options control the tool address

### Requirement: Self-contained packaged development

Packed CLI development SHALL run the backend without a checkout, inspector distribution, Next/React, local history store or Node UI prerequisite. Optional enabled inspection SHALL acquire only a lightweight session bridge. The separately installed/run tool SHALL own UI/store processes; its absence, initialization or failure SHALL not affect healthy backend availability.

#### Scenario: Packed development starts outside the monorepo

- **WHEN** a generated project installs the packed CLI in a temporary directory and runs development
- **THEN** the backend and OpenAPI start and shut down without `RELKIT_INSPECTOR_ROOT`; separately selected reference and standalone inspector work only with their explicit requirements

#### Scenario: Port is occupied

- **WHEN** a requested backend or enabled bridge port cannot be bound
- **THEN** startup identifies the port and its applicable override without leaving failed owned child processes running
- **AND** a backend conflict fails startup without reporting backend Ready, while a bridge conflict reports its independent unavailability

#### Scenario: Inspector port is occupied

- **WHEN** the independently invoked tool's UI port cannot be bound
- **THEN** the standalone tool reports its port and override, the backend remains available, and the tool finalizes its own failed children

### Requirement: Generated templates teach service composition

Every generated template SHALL use grouped service-first source layout and public service APIs within the actual RELKIT backend application root. The API and agent templates SHALL demonstrate public service functions, direct invocation, and applicable events/tools; the minimal template SHALL contain one small `hello` service without speculative integrations. Fullstack SHALL preserve its existing frontend/backend wrapper and apply the layout only within its RELKIT backend. Template maintenance SHALL NOT bypass existing public creation certification gates.

#### Scenario: API template is generated

- **WHEN** a developer creates a certified API template
- **THEN** its route maps to a public service function, nested calls use service members, and all source descriptors live beneath `src/services/<service>` or the routes/platform layers

#### Scenario: Minimal template is generated

- **WHEN** a developer creates the minimal template
- **THEN** it contains one service and one function under `src/services/hello` and does not scaffold empty categories, agents, events, database, or auth

#### Scenario: Fullstack template is exercised

- **WHEN** a fullstack candidate is validated or a certified fullstack tuple is created
- **THEN** grouped paths are relative to its existing backend application root and neither frontend organization nor wrapper launch behavior is changed by the service layout

### Requirement: Agent template derives a tool from a function

The agent template SHALL expose one useful function through `asTool`, configure both `defaultProvider` and `defaultModel` with named model providers, explicitly install its selected native agent engine and use deterministic native test models outside production, and avoid a duplicate tool handler or wrapper module.

#### Scenario: Agent project is generated

- **WHEN** the generated agent handles a request that needs its tool
- **THEN** the selected native agent tool loop invokes the original function once through the common engine and the generated tests assert its validated result and trace

### Requirement: API template explains independent event fan-out

The API template SHALL include one contract-only domain event, one normal function that declares it in `publishes`, and at least two independently testable `defineEventFunction` reactions with distinct responsibilities; its documentation SHALL state at-least-once and independent-failure semantics without selectors, callback listeners, or compatibility APIs.

#### Scenario: Template event is published

- **WHEN** the example publishes its domain event
- **THEN** both event functions become eligible, one function's failure cannot roll back the other's success, and deterministic tests can deliver and inspect each independently

### Requirement: Default generated projects are cloud free

Both creation entry points SHALL write no cloud host and no deployment engine, SHALL omit AWS and
Pulumi packages and configuration, and SHALL start the default route without Docker or cloud
credentials. The `minimal` and `api` templates SHALL declare no store and SHALL install, check, test,
build and run without Docker. The `agent` and `fullstack` templates SHALL declare
`cache: { default: redis() }`, the `tasks` template SHALL declare `database: { default: postgres() }`,
and each of the three SHALL ship a `compose.yaml` with only those services; their first `relkit dev`
needs those services running, and their tests need none. No template SHALL write `docker()`, `jobs`,
`defaults`, `deployment` or a local provider.

#### Scenario: Default API project is generated

- **WHEN** a developer accepts all defaults
- **THEN** the project can install, check, test, build, and run locally without Docker, AWS, Pulumi, or cloud environment values

#### Scenario: A template with stores is generated

- **WHEN** a developer creates the `agent`, `fullstack` or `tasks` template
- **THEN** its config names one entry per store it uses, its `compose.yaml` holds the matching service,
  its README runs `docker compose up -d` before `relkit dev`, and its tests pass with no service running

#### Scenario: AWS and Pulumi are selected

- **WHEN** generation receives `--cloud aws --deploy pulumi`
- **THEN** creation stops with an unknown-option usage error before any file is written, and no
  supported option adds an `@relkit/aws` or `@relkit/pulumi` dependency, a `deploy` script or a
  `deployment` key

### Requirement: Interactive and headless command resolution

The CLI SHALL prompt for omitted required choices only when stdin and stderr are interactive terminals and neither CI nor JSON mode is active. Headless resolution SHALL use explicit flags, a unique or configured project default, the documented scaffold default, then a usage error when ambiguity remains. Running `relkit` without a command SHALL open a context-aware action menu interactively and print help otherwise.

#### Scenario: Root command runs in a terminal

- **WHEN** a user runs `relkit` in an interactive terminal
- **THEN** the CLI presents actions derived from the current project context

#### Scenario: Root command is redirected

- **WHEN** `relkit` has no command and output is redirected, CI is active, or JSON mode is requested
- **THEN** the CLI does not prompt and emits normal help using existing exit semantics

### Requirement: Shared project creation workflow

`create-relkit` and `relkit create` SHALL resolve the same name, destination, template, examples, install, and Git choices and SHALL invoke the same staged generator. Interactive creation SHALL ask for a missing project name and choices for starter template and destination when their flags are omitted, then ask for final confirmation. It SHALL NOT ask for a jobs service. Defaults SHALL remain minimal with Git initialization enabled without a Git question. Explicit supported flags SHALL override defaults and bypass their corresponding questions. Further artifact customization SHALL use the existing add commands after creation.

#### Scenario: Equivalent create entrypoints are used

- **WHEN** both entrypoints receive equivalent choices
- **THEN** their normalized generated projects are byte-identical

#### Scenario: Headless customization is needed

- **WHEN** automation creates a project non-interactively
- **THEN** it can perform customization through subsequent `relkit add` commands without an encoded recipe format

#### Scenario: Interactive defaults are accepted

- **WHEN** a developer creates a project interactively without advanced flags
- **THEN** creation asks for a missing name, offers the starter template and destination, then asks for final confirmation
- **AND** accepting defaults creates the minimal project without jobs, initializes Git without a Git question, and does not offer repeated staged additions

#### Scenario: Explicit creation choices are supplied

- **WHEN** a developer provides `--template` and `--directory` interactively
- **THEN** creation honors those values without asking their corresponding questions
- **AND** `--no-git` disables Git initialization without adding a Git question

### Requirement: Complete add command surface

The CLI SHALL expose add commands for service, function, error, event, event-function, job, cache, bucket, tool, prompt, agent, constants, route, middleware, transform, database, auth, email, pdf, pdf-block, and notification. Each command SHALL accept its documented headless flags, prompt for unresolved choices interactively, normalize friendly names with a preview, and generate compile-ready source following current authoring conventions.

#### Scenario: Friendly artifact name is entered

- **WHEN** a user enters `Send Receipt` for a function
- **THEN** the preview and plan identify `send-receipt.function.ts`, `sendReceipt`, and its domain-qualified stable identity before any write

#### Scenario: Internal service member is requested

- **WHEN** `add function` or `add event` receives `--internal`
- **THEN** the descriptor is created in the selected domain but omitted from `defineService`

#### Scenario: Route path is added

- **WHEN** `add route /users/:id/details` succeeds
- **THEN** it creates `src/routes/users/[id]/details/route.ts`, and required and optional catch-all parameters use `[...name]` and `[[...name]]`

#### Scenario: Friendly email name is entered

- **WHEN** a user enters `Order Receipt` for an email in the `orders` service
- **THEN** the preview and plan identify `emails/order-receipt.email.ts`, `src/templates/emails/order-receipt.tsx`, `orderReceipt`, and its domain-qualified stable identity before any write

#### Scenario: Friendly notification name is entered

- **WHEN** a user enters `Order Shipped` for a notification in the `orders` service
- **THEN** the preview and plan identify `notifications/order-shipped.notification.ts`, `orderShipped`, and its domain-qualified stable identity before any write

### Requirement: Service bundles are deterministic and coherent

`add service` without a mode SHALL create a service and one public example function. Repeated `--include` values SHALL select a custom bundle. `--full` SHALL atomically create the documented domain artifacts and route, wire their service, error, event, consumer, job, tool, prompt, agent, and route relationships, and add usable fallback profiles without prompting for integrations.

#### Scenario: Full service has no configured profiles

- **WHEN** a full bundle is added to a project without compatible profiles
- **THEN** it adds `database`, `cache` and `storage` entries and an OpenAI model in `providers` using `gpt-5-mini`, then warns about `OPENAI_API_KEY`

#### Scenario: Full service is planned

- **WHEN** the target project already contains any colliding file, identifier, export, service member, route method, profile, environment name, script, or package declaration
- **THEN** the entire request fails before mutation and no bundle subset is written

### Requirement: Scaffold mutations are transactional

Every add request SHALL display its files, edits, packages, profiles, warnings, and next steps before mutation; explicit commands SHALL proceed without an extra confirmation. The operation SHALL preserve unrelated dirty files, install changed dependencies once, validate with a development check, and restore new and previously existing touched files, file modes, and lockfile bytes when installation or validation fails.

#### Scenario: User cancels a prompted plan

- **WHEN** the user cancels before application
- **THEN** the target project remains byte-for-byte unchanged and the CLI reports cancellation

#### Scenario: Validation fails after writes

- **WHEN** the post-write project check fails
- **THEN** the operation restores its complete snapshot while leaving unrelated working-tree changes untouched

#### Scenario: Installation is disabled

- **WHEN** `--no-install` is used and a newly required package is unavailable
- **THEN** validation is skipped only for that reason and the result reports exact install and check commands

### Requirement: Add results and failures are stable

An add operation SHALL return created files, updated files, installed packages, structured warnings, verification status, and exact next steps. JSON mode SHALL emit exactly one result or failure object on stdout with prompts, color, progress, notes, and spinners disabled. Usage and ambiguity failures SHALL exit 2, operational failures SHALL exit 1, and interrupt cancellation SHALL exit 130 with stable failure codes for usage, invalid project, collision, unsupported source shape, installation, validation, and cancellation. A failed project check SHALL be read as data, not from printed text, and its failure SHALL name what was being added as the user typed it, say that nothing was changed only when that is true, and list each finding with whether its file was written by the command. A failure that is not a check finding SHALL keep its own code.

#### Scenario: JSON add succeeds

- **WHEN** an add command is run with `--json`
- **THEN** stdout contains one parseable result object and all human progress is suppressed or sent outside stdout

#### Scenario: Canonical source cannot be edited safely

- **WHEN** a required service, application, or environment object uses an ambiguous dynamic, spread, or computed shape
- **THEN** the operation reports `unsupported-source-shape` and performs no writes

#### Scenario: The scaffold fails its own check

- **WHEN** `relkit add service pub_settings` writes a function whose ID fails the project check
- **THEN** the failure names `pub_settings`, says in a terminal that nothing was changed, shows the ID found beside the one expected, marks the file as generated and rolled back, and says where to report it

#### Scenario: The project already had an error

- **WHEN** an add command runs in a project whose own file fails the check
- **THEN** the failure lists that finding with its own fix and docs link, and does not report a RelKit bug

#### Scenario: A step is left pending

- **WHEN** an add command leaves only stale auth entities or a pending migration for the user to run
- **THEN** the files are kept and the pending step is reported, not a failed check

#### Scenario: The project CLI is older

- **WHEN** the nested check is answered by an older CLI or prints no result
- **THEN** the failure still names what was being added and shows the check's output, and nothing is kept half written

### Requirement: Database and authentication scaffolds are complete

Database scaffolding SHALL generate one database service with `defineDatabase`, a non-empty entity, the `database` entry of the application for the driver chosen with `--driver`, blank environment examples, ignore rules, the RelKit package of that driver, and generate/migrate scripts without running migrations. It SHALL reuse a `database` entry that exists, and SHALL NOT accept an `orm` option. Authentication scaffolding SHALL use Better Auth, reuse or chain database creation, generate the auth entities from the Better Auth config instead of the generic entity when chained, enable email/password authentication, declare blank secret examples, and mount the default `/api/auth` catch-all route without generating secrets.

#### Scenario: SQLite database is added with defaults

- **WHEN** `add database` is resolved headlessly without a driver
- **THEN** it adds `database: { default: sqlite() }`, a database service with an `items` entity, and reports the migration commands as next steps

#### Scenario: Auth is added without a database

- **WHEN** Better Auth is added to a project without a database service
- **THEN** the same transaction creates the selected database with the generated auth entities and omits the generic `items` entity

#### Scenario: The entry exists

- **WHEN** `add database` runs in an application that already declares a `database` entry
- **THEN** the entry is reused and the configuration is not edited

#### Scenario: A removed option

- **WHEN** `relkit add database --orm drizzle` is run
- **THEN** it fails with a usage error before any write and names `--driver`

### Requirement: Packed task projects work without repository source

Generated task projects SHALL contain published dependencies, config, task/job/domain source, submission route, generated-client use, tests, safe env examples, a `compose.yaml` with one Postgres service, README and dev/check/test/typecheck/build/start scripts. Their config SHALL declare `database: { default: postgres() }`, so jobs and schedules run on Postgres with no job service and no account. Examples SHALL retain run IDs and idempotency keys for recovery and use simulated business services. A restart on Postgres SHALL preserve accepted work; existing minimal/api/agent templates SHALL remain valid.

#### Scenario: Fresh packed installation

- **WHEN** a new directory installs the packed release and follows its README, which runs `docker compose up -d` before `relkit dev`
- **THEN** generation, checks, job execution on Postgres, watch and restart succeed, and explicitly enabled/separately run Inspector succeeds without unpublished exports or paid APIs

#### Scenario: Tests need no service

- **WHEN** the generated project's tests run with no service started
- **THEN** they pass on the test fakes

### Requirement: Required dependency repairs are portable and transactional

When a selected scaffold needs a compatibility repair, generation and add SHALL deliver the repair asset and its relative manifest registration before installation. Add SHALL preserve unrelated registrations, reuse byte-identical assets, reject conflicting registrations or assets before mutation, and snapshot the manifest, repair asset, and lockfile. A repair-only change SHALL trigger installation when installation is enabled.

#### Scenario: Packed generator selects a repaired dependency

- **WHEN** a clean standalone application selects a dependency requiring a repair through a packed generator or add command
- **THEN** installation applies the packaged repair without accessing repository source or prepatched workspace dependencies

#### Scenario: Repair conflicts with an existing asset

- **WHEN** the requested repair path or registration contains differing existing content
- **THEN** the operation reports a collision without overwriting existing content

#### Scenario: Repair-only installation fails

- **WHEN** the dependency already exists but a new repair is required and installation or validation fails
- **THEN** the repair, manifest, and lockfile return to their original bytes while unrelated edits remain intact

### Requirement: Post-install development preparation

`relkit dev --prepare` SHALL check the project without opening a development listener or the
Inspector, SHALL store the check's result in the project's cache and SHALL NOT publish a server
generation or a relocatable snapshot. `--no-install` next steps SHALL list the install, check and dev
commands for the project's package manager in order, with local executable resolution and no implicit
package download.

#### Scenario: Installation was skipped

- **WHEN** the developer follows the printed post-install workflow in a generated project
- **THEN** each command succeeds, no server runs until `dev`, and the first `dev` start meets the
  development startup budget

#### Scenario: Source becomes invalid before preparation

- **WHEN** a project's source is invalid when `relkit dev --prepare` runs
- **THEN** preparation reports the errors with source locations and exits non-zero without starting a
  server

#### Scenario: A created project starts from its cache

- **WHEN** `create-relkit` has created and installed a project and the developer runs the dev command
- **THEN** the first start evaluates no application module

#### Scenario: The project is moved

- **WHEN** a prepared project's directory is moved or copied to another path and the dev command runs
- **THEN** the start succeeds, whether or not it can use the cache

### Requirement: Add commands preserve the selected application layout

All service-owned add operations SHALL use the same authored-evidence layout selection as compilation, keep valid flat applications flat, use grouped layout for empty applications, and reject mixed or ambiguous layouts before mutation. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Generic service selection SHALL exclude database/auth singletons; specialized scaffolds SHALL use their own service contracts in the selected layout. Existing public/internal defaults, route paths, and transactional add behavior SHALL remain unchanged. HTTP middleware SHALL remain under Routes without requiring service selection.

#### Scenario: Artifact is added to an existing application

- **WHEN** the same function add request targets valid flat and grouped orders applications
- **THEN** it creates the function beneath each application's selected orders root and updates the corresponding public boundary without changing the logical function identity

#### Scenario: Database or auth is added

- **WHEN** specialized scaffolding selects a supported dialect and creates or reuses its singleton services
- **THEN** schema, model, config, and auth route references use the selected layout without wrapping those services in generic `defineService` or running migrations

#### Scenario: Middleware is added or layout is mixed

- **WHEN** middleware is added to a valid application or any add command encounters mixed service evidence
- **THEN** middleware uses Routes without a service prompt, while mixed-layout additions fail before writing files

### Requirement: Layout migration starts with a read-only preview

The CLI SHALL provide `relkit migrate layout` as a read-only preview and require `--write` to apply the migration. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Preview SHALL report complete service-directory moves, resolvable import/re-export and alias rewrites, affected tooling/documentation paths, conflicts, unresolved references, and expected logical-identity preservation. Preview SHALL NOT modify project files, lockfiles, generated artifacts, runtime state, or resources. Mixed/invalid input SHALL produce actionable diagnostics. Already grouped valid applications SHALL return a no-op result.

#### Scenario: Flat application is previewed

- **WHEN** `relkit migrate layout` or its `--json` form examines a valid flat application
- **THEN** the deterministic plan identifies moves and rewrites while project contents and state remain unchanged

#### Scenario: Computed tooling path is found

- **WHEN** a reference affecting a proposed move cannot be rewritten reliably
- **THEN** preview identifies the source and manual action, and write mode refuses that unresolved plan without guessing a replacement

#### Scenario: Migration is repeated

- **WHEN** migration runs against an already grouped valid application
- **THEN** it reports no changes without generating new edits or rewriting unrelated files

### Requirement: Applied layout migration is coordinated and recoverable

Migration SHALL move complete service directories, keep Routes and Platform in place, apply syntax-aware source rewrites, and validate the staged application and logical compatibility before finalizing. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

Write mode SHALL refuse destination conflicts, dirty tracked files in the touched set, changes since preview validation, and an identified active development session. Unrelated dirty files SHALL be preserved. Non-Git applications SHALL receive the same conflict, snapshot, and validation protections without requiring a repository. Migration SHALL record its exact edit set and support `relkit migrate layout --rollback <receipt>` with conflict checks. Failed validation or application SHALL restore touched bytes and modes, remove only newly created owned files, and preserve recoverable records if restoration itself fails.

Migration SHALL NOT move migration history, run migrations or seeds, modify credentials, rename provider profiles, change deployed resources, discard lockfiles, or delete `.relkit/` wholesale. Backups and recovery records SHALL remain local with restricted permissions; stdout and JSON SHALL expose paths/status rather than file contents or secrets. If a concurrent edit prevents safe restoration, migration SHALL preserve that edit, retain the recovery record, and report incomplete recovery rather than overwrite the edit or claim successful rollback.

#### Scenario: Staged application changes identity

- **WHEN** staged validation detects altered logical IDs, public contracts, authorization declarations, provider ownership, or deployment resource identities
- **THEN** migration fails without publishing the staged source to the application

#### Scenario: Write conflicts with user edits

- **WHEN** a touched tracked source is dirty, a destination already exists, or a planned input changes before publication
- **THEN** migration refuses without overwriting the conflict and reports the affected paths

#### Scenario: Publication fails partway through

- **WHEN** an injected failure occurs after some source edits have been applied and no concurrent edit conflicts with restoration
- **THEN** restoration returns touched sources to their original bytes and modes while preserving unrelated changes, lockfiles, state, journals, and observability records

#### Scenario: Rollback encounters a later edit

- **WHEN** rollback finds that a migration-owned output differs from the receipt's post-migration fingerprint
- **THEN** rollback refuses the conflicting restoration and reports manual recovery rather than overwriting the later edit

### Requirement: Migration results follow the CLI contract

Migration help, examples, completions, and generated reference SHALL share the existing command metadata. All remaining normative obligations below SHALL also hold.

#### Scenario: All normative obligations are evaluated

- **WHEN** implementation or final acceptance evaluates this requirement
- **THEN** all of the following remaining obligations hold:

JSON mode SHALL emit one structured result or failure with selected layout, moves/edits, warnings/conflicts, verification status, receipt location when applicable, and exact next steps. Usage failures SHALL exit 2, operational failures SHALL exit 1, and interruption SHALL exit 130 after owned cleanup. Migration SHALL recommend stopping development before coordinated changes and explain preparation of fresh generated artifacts after a successful move.

#### Scenario: Headless migration fails

- **WHEN** `relkit migrate layout --write --json` encounters a conflict or validation error
- **THEN** stdout contains one parseable failure object, no prompt or progress corrupts it, and the exit status follows the documented failure category

### Requirement: Generated backend applications omit unsolicited frontend scaffolding

Default backend templates and database/auth additions SHALL NOT introduce frontend pages, demo interfaces, app.js, assets.css, or other frontend scaffolding. Explicitly selected fullstack functionality and existing frontend work SHALL remain intact.

#### Scenario: Backend database or auth is added

- **WHEN** a generated backend application adds database or authentication support
- **THEN** the output contains the required backend service, schema, configuration, and route artifacts without unsolicited frontend files

#### Scenario: Fullstack functionality is selected

- **WHEN** an explicitly selected fullstack candidate is exercised
- **THEN** its frontend/backend wrapper remains functional and backend defaults do not remove requested frontend functionality

### Requirement: Generated ignore rules cover framework output and retain migration source

Every applicable template SHALL ignore the complete .relkit directory within its application root while preserving other ignore rules. Database scaffolding SHALL keep SQL migration files and required metadata outside ignored framework output and SHALL NOT add rules that ignore its migration history.

#### Scenario: Framework adds another output directory

- **WHEN** a generated application contains a previously unknown subdirectory beneath .relkit
- **THEN** Git ignores its contents without another template change

#### Scenario: Migration files are generated

- **WHEN** the generated database command produces SQL and required metadata under the database service
- **THEN** Git can track those files while framework output, local database files, and secrets remain ignored

### Requirement: Database migration history belongs to the database service

New grouped database scaffolds SHALL configure migration output beneath src/services/database/migrations, alongside the owning service and schema. SQL and required metadata SHALL form one ordered, Git-trackable history for the shared database; business services SHALL NOT receive independent histories as part of this change.

#### Scenario: A new database scaffold is generated

- **WHEN** SQLite, PostgreSQL, or MySQL database scaffolding is selected
- **THEN** its migration configuration targets the owning database service's migrations directory and its next steps distinguish generation from explicit execution
- **AND** scaffolding itself does not run migrations

#### Scenario: Authentication shares the database

- **WHEN** auth scaffolding creates or reuses the database service
- **THEN** authentication and business tables use the same ordered migration history and the intentional auth protocol handler remains unchanged

#### Scenario: Auth is added to an existing database service

- **WHEN** auth is added after a database-only scaffold has an existing schema and applied migration
- **THEN** existing schema exports and migration history remain intact, auth tables are added through a subsequent migration in the same history, and unrelated existing data remains accessible

### Requirement: Migration dependencies are loaded only for migration execution

Migration tooling SHALL resolve optional database dependencies from the application and load them only for selected migration execution. CLI help and unrelated no-database workflows SHALL work without ORM/Kit installed. Missing dependencies SHALL produce an actionable failure without implicit downloads, workspace fallback, or eager database initialization.

#### Scenario: No-database application uses the CLI

- **WHEN** a clean no-database application requests help or runs supported create/check/dev commands without migration dependencies
- **THEN** those commands succeed without installing ORM/Kit or evaluating database configuration

#### Scenario: Packed migration tooling is unavailable

- **WHEN** a packed consumer invokes db migrate without a required dependency or packaged worker
- **THEN** it fails clearly without importing repository source, relying on a hoisted dependency, or fetching a package automatically

### Requirement: Migration results follow invocation ownership and output conventions

Migration execution SHALL emit one secret-safe result in JSON mode and join owned connection/process cleanup before success. Usage/configuration failures SHALL exit 2, operational failures 1, and interruption 130. Failed SQL SHALL NOT be automatically retried or reported as rolled back unless the selected driver proves rollback.

#### Scenario: Tooling writes diagnostic output during a JSON invocation

- **WHEN** entity evaluation or the migrator writes output while `relkit db migrate up --json` runs
- **THEN** stdout contains exactly one structured success/failure object, diagnostics do not expose connection values, and success identifies command, driver, database service and migration folder without invented applied-migration counts

#### Scenario: Execution fails or is interrupted

- **WHEN** SQL execution fails or the invocation is cancelled
- **THEN** owned connections and child processes are cleaned up, the command reports the corresponding failure exit, and it does not claim successful application or automatic reversal of already-applied SQL

#### Scenario: Help is requested

- **WHEN** migration help is requested without a valid database entry
- **THEN** help renders without evaluating entities, opening a connection, or launching a migration worker

### Requirement: Migration history remains stable across sample layout changes

Repository sample updates SHALL preserve migration contents, identifiers, ordering, required metadata, stored data, and the database's applied-migration log. Moving source history SHALL NOT reset migration state or reapply completed migrations. No legacy-app upgrade command or compatibility layer SHALL be required for this change.

#### Scenario: Sample with applied migrations adopts the new directory

- **WHEN** an existing sample's migration files and configuration are moved to the new service-owned directory
- **THEN** file contents, identifiers, ordering, metadata, and the database's applied log remain unchanged and a migration run applies nothing twice

#### Scenario: Fresh and previously migrated databases advance

- **WHEN** a new migration is generated after an initial history has been applied
- **THEN** a fresh database applies the full history in order, the previously migrated database applies only the new migration, and repeated runs leave both schemas and data unchanged

### Requirement: Changed templates require fresh independent acceptance evidence

Template and packaged guidance changes SHALL regenerate affected readiness evidence in CI from the
candidate bytes. Tests SHALL distinguish local source checks, packed consumer behavior, functional
readiness and separately measured performance. Evidence SHALL decide which combinations creation
reports as tested, not which combinations it offers.

#### Scenario: A template skill or migration command changes

- **WHEN** changed template or package bytes invalidate existing evidence
- **THEN** CI measures the affected combinations again with fresh identities, without relabeling
  historical results or changing readiness or performance thresholds

#### Scenario: A dialect or packed scenario cannot be verified

- **WHEN** a required local dependency, service, or resource budget prevents verification
- **THEN** the implementation report identifies the exact skipped or blocked scenario and does not
  claim complete affected-behavior acceptance

### Requirement: Creator and wrapper bootstrap remain lightweight

The creator SHALL own prompts, template rendering, filesystem transactions, package-manager choice and explicit install/Git choices without compiler-backed existing-project editing. The wrapper SHALL delegate creation without installing the full CLI and resolve other commands from the compatible project CLI without recursion or duplicate binaries.

#### Scenario: Direct and wrapped creation run through package runners

- **WHEN** supported bunx/npx versions invoke create-relkit and relkit create with equivalent options
- **THEN** both generate equivalent projects, preserve package-manager choice and diagnose missing Bun accurately without expanding backend runtime support

### Requirement: Existing-project edits retain compiler-backed transactions

Add/discovery/edit tooling SHALL remain CLI-owned and use existing AST analysis, transactional writes and checks. Creator exports SHALL NOT re-export heavy tooling or create a creator/tooling/CLI dependency cycle.

#### Scenario: A selected capability is added

- **WHEN** add plans an existing-project edit
- **THEN** the preview identifies selected package requirements and AST edits; unsupported source shapes and collisions fail before mutation, and existing rollback/lockfile protections remain effective

### Requirement: Production start is independent of development CLI

Generated production scripts SHALL run NODE_ENV=production bun run --no-env-file .relkit/build/server/index.js using the emitted JavaScript entrypoint. The complete selected runtime artifact SHALL run after production-only installation and relocation without CLI/compiler/inspector or deployment-only packages; relkit start SHALL remain only convenience delegation.

#### Scenario: Production artifact is relocated

- **WHEN** the artifact and declared runtime closure move outside the workspace and development dependencies are absent
- **THEN** startup, selected native/worker assets, readiness and shutdown work using the documented path/environment contract without fallback to tooling

### Requirement: Historical inspection commands use the optional tool

Ordinary jobs/provider commands SHALL retain their application/provider paths and authorization without the UI/store. Historical inspection commands SHALL resolve the optional tool locally without implicit download. Initial standalone delivery SHALL not add a new relkit inspector alias.

#### Scenario: Historical tool is absent

- **WHEN** a user requests tool-owned history with no installed tool
- **THEN** guidance identifies the explicit installation/run action and no DuckDB or UI dependency is loaded by the core CLI

### Requirement: Every template can be created

`create-relkit` SHALL offer the `minimal`, `api`, `agent`, `fullstack` and `tasks` templates on every
Tier 1 runtime.

#### Scenario: API template on the newest Bun

- **WHEN** a developer runs `bunx create-relkit@latest my-app --template api` on the newest Bun
  release
- **THEN** the project is created and its dev server serves the template's routes

### Requirement: Add covers backends and exporters

`relkit add` SHALL add the entry a new feature needs (in `database`, `cache`, `storage` or `providers`) and
telemetry exporters as transactional edits, and SHALL reuse an entry that exists.

#### Scenario: Add the Postgres backend

- **WHEN** a developer runs `relkit add jobs --provider postgres`
- **THEN** a Postgres `database` entry, its dependency and the environment example are added, unless the entry exists, and `relkit check` passes, or
  every change is rolled back

### Requirement: Templates use the public package layout

Generated projects SHALL depend on `relkit` and only the `@relkit/*` packages they use, all on one
version, SHALL use Zod 4 for schemas, SHALL have no direct `effect` dependency, and their `start`
script SHALL run `relkit start`.

#### Scenario: Generated package manifest

- **WHEN** the `api` template is created
- **THEN** its RelKit packages share one version, `zod` is a dependency, `effect` is not a direct
  dependency, and `start` runs `relkit start`

### Requirement: Fresh clones type-check

A generated project SHALL type-check after a fresh clone and dependency install, without first running
`relkit check` or `relkit dev`.

#### Scenario: Fresh clone

- **WHEN** a developer clones a generated project and installs its dependencies
- **THEN** `tsc --noEmit` succeeds

### Requirement: Generated database code runs on every Tier 1 runtime

`relkit add database` SHALL generate a database service and scripts that run on Bun and on Node for every supported dialect, and SHALL add the driver dependency the selected runtime needs.

#### Scenario: PostgreSQL in an npm project

- **WHEN** a project created with npm adds a PostgreSQL database
- **THEN** `npm run check`, `npm run dev` and `npm run db:migrate` succeed on Node without Bun installed

### Requirement: Manifest fields match the package manager

Creation SHALL write only the patch and install-script fields that the selected package manager honours, and SHALL tell the user when a declaration-only repair is skipped.

#### Scenario: Creation with npm

- **WHEN** a project is created with npm
- **THEN** its manifest contains no field that npm ignores silently

### Requirement: Commands explain missing prerequisites

A command whose prerequisite is missing SHALL fail with a `RELKIT_*` code and the command that produces the prerequisite. A failed configuration load SHALL show the configuration's own message. An unknown command SHALL be reported as unknown, with the available commands.

#### Scenario: Start without a build

- **WHEN** `relkit start` runs and no build exists
- **THEN** the diagnostic names `relkit build`

#### Scenario: Migration configuration throws

- **WHEN** `relkit db migrate up` runs and loading the application's configuration throws because a variable is unset
- **THEN** the diagnostic includes that message

#### Scenario: Nothing to migrate

- **WHEN** `relkit db migrate up` runs with no pending migration
- **THEN** the output says the database is up to date

### Requirement: Check reports the root cause alone

When evaluation fails, `relkit check` SHALL report the evaluation diagnostics without type errors that only follow from the missing generated registries, and `relkit graph` SHALL say that the last check failed.

#### Scenario: One failing import

- **WHEN** a service file fails to load
- **THEN** `relkit check` prints one error, and `relkit graph` refers to that failed check

### Requirement: Provider diagnostics point at the binding

A diagnostic about a provider binding SHALL point at the binding's entry in the configuration and SHALL name a valid replacement.

#### Scenario: Local-only bucket at build time

- **WHEN** `relkit build` rejects a local-only bucket binding
- **THEN** the location is the bucket entry and the message names a connected or infrastructure source

### Requirement: Doctor reports runtime blockers

`relkit doctor` SHALL report application imports that the current runtime cannot load, environment files the current runtime will not read, and manifest fields the package manager ignores.

#### Scenario: Node with a Bun-only service

- **WHEN** `relkit doctor` runs on Node in a project whose database service imports a Bun-only driver
- **THEN** it reports that import as a blocker

### Requirement: Doctor validates integrations and connection names

Doctor SHALL validate installed selected integration exports and protocols, required binding value names, source compatibility and duplicate identities without executing unselected integration code or resolving secrets.

#### Scenario: Connection variables are unset

- **WHEN** doctor checks a binding whose names are unset
- **THEN** it lists the names and the `relkit docker` command

### Requirement: Jobs commands and scaffolds use the shared contract

The CLI SHALL provide jobs list, runs list/get/watch, trigger, cancel, retry, capabilities and native schedule administration with JSON output, bounded filters and nonzero rejection/unknown outcomes. Command names, inputs and flags SHALL follow design section 0.10. Add flows SHALL support task artifacts, task-target jobs with Postgres jobs, without accounts.

#### Scenario: Unknown native write acknowledgement

- **WHEN** a CLI trigger or retry loses its acceptance response
- **THEN** JSON contains the stable operation/key and the exit status is nonzero

#### Scenario: Removed scaffold choice

- **WHEN** `relkit add` is asked for a Docker jobs provider
- **THEN** the command fails with a usage error before any write

### Requirement: Migration execution reads the database services

Generated applications SHALL expose db:generate and db:migrate commands that run `relkit db migrate create` and `relkit db migrate up`. The installed `relkit db migrate` commands SHALL read the application's database services, their entities and their `database` entries, and SHALL NOT accept `--config` or read a `drizzle.config.ts`. Reusable runner implementation SHALL reside in RELKIT tooling rather than copied application scripts. SQLite, PostgreSQL and MySQL SHALL work on Bun and on Node.

#### Scenario: A database service is selected

- **WHEN** a developer invokes `relkit db migrate status --database billing` or requests its help
- **THEN** execution uses that service's entry and history, and help documents the option, its default, and existing CLI output/exit conventions
- **AND** the command does not start the application or inspector or change the separate layout-migration command

#### Scenario: The removed option is given

- **WHEN** a developer runs `relkit db migrate --config drizzle.config.ts`
- **THEN** it fails with a usage error that names `relkit db migrate up`

#### Scenario: SQLite migration is run from a generated project

- **WHEN** a developer runs db:migrate with valid persistent SQLite configuration
- **THEN** the installed tooling applies pending migrations, closes its connection, and exits without requiring a copied runner

#### Scenario: Configuration cannot identify a persistent target

- **WHEN** the entry's connection variable is missing or SQLite is configured with an empty or in-memory target
- **THEN** migration exits nonzero with an actionable diagnostic without silently selecting another database or exposing secrets

#### Scenario: Migration history is missing or incompatible

- **WHEN** the service's history cannot be read by the migrator
- **THEN** execution fails before opening the target database, reports the appropriate generation or compatibility action, and does not initialize an empty history, reset the log, or silently select another directory

#### Scenario: PostgreSQL or MySQL migration is run

- **WHEN** a developer runs the generated migration commands against a PostgreSQL or MySQL database
- **THEN** the installed tooling uses the entry's target and service-owned history and reports errors with a nonzero exit status

### Requirement: Starters install only what was selected

Minimal/API starters SHALL include only actual core, development compiler/CLI, general testing and typechecking requirements. Agent and optional database/auth/jobs selections SHALL add their actual requirements. Inspector dependency/configuration SHALL be omitted unless selected; explicitly chosen frontend functionality SHALL be preserved. No dependency patch SHALL be registered for a database.

#### Scenario: A database is selected

- **WHEN** a scaffold selects a database
- **THEN** the RelKit package of its entry is added, the manifest names no `@mikro-orm/*` package or database client, and no dependency patch is registered

#### Scenario: No database is selected

- **WHEN** a scaffold selects no database
- **THEN** the project's manifest names no database package

### Requirement: Email and PDF scaffolds are a descriptor and a template

`relkit add email <name>` SHALL create the descriptor `emails/<name>.email.ts` in the selected service and
the template `src/templates/emails/<name>.tsx`. `relkit add pdf <name>` SHALL create `pdfs/<name>.pdf.ts`
and `src/templates/pdfs/<name>.tsx`. Neither command SHALL edit `service.ts`. In the flat layout the
descriptor folder SHALL be created beside that service's `service.ts`; the template path is the same.

#### Scenario: An email is added

- **WHEN** `relkit add email order-receipt --service orders` succeeds
- **THEN** both files exist and `service.ts` is unchanged

#### Scenario: A PDF is added

- **WHEN** `relkit add pdf invoice --service orders` succeeds
- **THEN** `src/services/orders/pdfs/invoice.pdf.ts` and `src/templates/pdfs/invoice.tsx` exist and
  `service.ts` is unchanged

#### Scenario: A flat-layout application

- **WHEN** `relkit add email welcome --service accounts` runs in an application with
  `src/accounts/service.ts`
- **THEN** it creates `src/accounts/emails/welcome.email.ts` and `src/templates/emails/welcome.tsx`

#### Scenario: The template name is taken

- **WHEN** `relkit add email invoice --service billing` runs and `src/templates/emails/invoice.tsx` exists
- **THEN** the preview says the name is taken, and the command writes nothing unless the developer chooses to
  share that template or picks another name

### Requirement: Scaffolded emails and PDFs are ready to preview

A scaffolded descriptor SHALL hold an input schema and one example, and a scaffolded template SHALL type its
props with `TemplateProps<"<id>">` for the descriptor's id and SHALL import no file of a service. The
command SHALL regenerate the context registry, so the id resolves before its check runs. The result SHALL
pass `relkit check` with no warning, or every change of the command SHALL be rolled back.

#### Scenario: The scaffold passes the check

- **WHEN** `relkit add email order-receipt --service orders` succeeds
- **THEN** `relkit check` passes with no warning about examples, and the Inspector can preview the email

#### Scenario: The scaffolded template

- **WHEN** `relkit add email order-receipt --service orders` succeeds
- **THEN** `src/templates/emails/order-receipt.tsx` declares its props with `TemplateProps` and the id the
  scaffolded descriptor has, imports nothing from `src/services`, and `bun run typecheck` passes

#### Scenario: The scaffold fails its check

- **WHEN** the check after either command fails
- **THEN** every file and every edit of the command is rolled back

### Requirement: The first email or PDF prepares the project

The first `relkit add email` SHALL install `react` and `react-email`, and the first `relkit add pdf` SHALL
install `react` and `takumi-pdf` at the pin, each with `@types/react` as a development dependency. Both
SHALL make three edits to `tsconfig.json`: `"jsx": "react-jsx"`, `src/templates/**/*.tsx` in `include`, and
`.relkit/generated/template-checks.ts` in `files`. The edits SHALL be in the command's transaction, keep
the file's other content and comments, and be skipped when present.

#### Scenario: The first email in a fresh project

- **WHEN** `relkit add email welcome` runs in a project created from the `api` template
- **THEN** `react` and `react-email` are dependencies, `@types/react` is a development dependency,
  `tsconfig.json` has `"jsx": "react-jsx"`, includes `src/templates/**/*.tsx` and lists `template-checks.ts`
  under `files`, and `bun run typecheck` passes

#### Scenario: The props check runs after the scaffold

- **WHEN** a developer then adds a required prop to `src/templates/emails/welcome.tsx` that the input lacks
- **THEN** `bun run typecheck` fails in `template-checks.ts` and names the template

#### Scenario: A second email

- **WHEN** `relkit add email order-receipt` runs after the first
- **THEN** `package.json` and `tsconfig.json` are unchanged

#### Scenario: A PDF after an email

- **WHEN** `relkit add pdf invoice` runs in a project that already has an email
- **THEN** only `takumi-pdf` is installed and `tsconfig.json` is unchanged

#### Scenario: The install fails

- **WHEN** the package manager fails while installing the engine
- **THEN** no file of the command remains and `tsconfig.json` is as it was

### Requirement: The first add changes only what templates need

Neither `relkit add email` nor `relkit add pdf` SHALL add a `tsconfig.json` pattern that covers a `.tsx`
file outside `src/templates`. A package the project already has SHALL keep its version: the command SHALL
install only what is missing, and SHALL stop before any write, naming both versions, when the project's
`react` is outside the range the engine accepts.

#### Scenario: The first email in a fullstack project

- **WHEN** `relkit add email welcome` runs in a project created from the `fullstack` template
- **THEN** `react` and `@types/react` keep the versions the project had, only `react-email` is installed,
  and `bun run typecheck` passes for the root and for `web`

#### Scenario: A `react` the engine does not accept

- **WHEN** the project's `react` is outside the range `react-email` accepts
- **THEN** the command writes nothing, installs nothing and names the installed version and the accepted
  range

#### Scenario: A client file under `src`

- **WHEN** the first `relkit add email` runs in a project that has a `.tsx` file under `src` and outside
  `src/templates`
- **THEN** `tsconfig.json` gains no pattern that includes that file

### Requirement: The first email declares `EMAIL_FROM`

The first `relkit add email` SHALL add `EMAIL_FROM` to the environment example with an example sender, with
or without `--provider`, and SHALL NOT add it twice.

#### Scenario: The first email

- **WHEN** `relkit add email welcome` runs in a project with no email
- **THEN** the environment example has `EMAIL_FROM` with an example sender

### Requirement: A service named `templates` stops the scaffold

`relkit add email` and `relkit add pdf` SHALL stop before any write with `RELKIT_TEMPLATES_FOLDER_TAKEN`
when `src/templates/service.ts` exists. The message SHALL say to rename the service or to move to the
grouped layout with `relkit migrate layout`.

#### Scenario: A flat-layout application with a `templates` service

- **WHEN** `relkit add email welcome` runs in an application that has `src/templates/service.ts`
- **THEN** it writes nothing, installs nothing and names both ways out

### Requirement: Add email can add the provider entry

`relkit add email <name>` SHALL accept `--provider` with `resend`, `usesend` or `ses`. With the flag and
no entry that serves email, it SHALL add the entry to `providers`, install the adapter's package and add the
adapter's variables to the environment example, as transactional edits. It SHALL reuse an email entry that
exists. Without the flag it SHALL add no entry, and the application SHALL stay on the local outbox.

#### Scenario: The first email with a provider

- **WHEN** `relkit add email welcome --provider resend` runs in an application with no email entry
- **THEN** `providers` gains `email: resend()`, `@relkit/resend` is a dependency, the environment example
  names `RESEND_API_KEY` and `EMAIL_FROM`, and `relkit check` passes, or every change is rolled back

#### Scenario: An entry exists

- **WHEN** `relkit add email order-receipt --provider ses` runs in an application that has
  `providers: { email: resend() }`
- **THEN** the configuration is unchanged, and the result says that the existing entry `email` is used

#### Scenario: No flag

- **WHEN** `relkit add email welcome` runs in an application with no email entry
- **THEN** no entry and no adapter package is added, and the result says emails go to the local outbox

#### Scenario: An unknown provider

- **WHEN** `--provider` names a value outside the three
- **THEN** the command fails before any write and lists the three values

### Requirement: Email providers of the CLI come from one table

The values of `--provider` on `relkit add email` SHALL come from one table in the CLI with one row per
shipped email adapter: the value, the package, the factory and the variables it writes to the environment
example. Adding a shipped adapter SHALL need one row and no other change to the command. An adapter outside
the table SHALL be added to `providers` by hand, as the email adapter guide shows.

#### Scenario: An adapter ships later

- **WHEN** `@relkit/postmark` ships and its row is added to the table
- **THEN** `relkit add email welcome --provider postmark` adds `email: postmark()`, the package and
  `POSTMARK_SERVER_TOKEN`, and the help, the prompt and the error list show four values

#### Scenario: A third-party adapter

- **WHEN** a developer installs `relkit-acme-mail` and adds `email: acmeMail()` to `providers` by hand
- **THEN** `relkit check` passes and `relkit add email welcome` reuses that entry

### Requirement: PDF blocks come from the pdfcn registry

`relkit add pdf-block <name>` SHALL run the shadcn registry for `@pdfcn/takumi/<name>` and SHALL place the
files under `src/templates/pdfs/blocks/`. It SHALL list the files it will write before writing, SHALL NOT
overwrite an existing file without confirmation, and SHALL say in its result that the files are the
developer's to edit and that upstream fixes do not arrive on their own.

#### Scenario: A block is added

- **WHEN** `relkit add pdf-block invoice-minimal` succeeds
- **THEN** the files of `@pdfcn/takumi/invoice-minimal` exist under `src/templates/pdfs/blocks/`, none of
  them is a registered template name, and `bun run typecheck` passes

#### Scenario: The block exists

- **WHEN** the command runs again, a target file exists and the developer does not confirm
- **THEN** it writes nothing and names the file

#### Scenario: The registry cannot be reached

- **WHEN** the registry request fails
- **THEN** the command fails with a coded error that names the block and the registry, and writes nothing

### Requirement: PDF blocks are fetched at a recorded revision

The CLI SHALL record, beside the `takumi-pdf` pin, the revision of the pdfcn registry its blocks come from.
`relkit add pdf-block` SHALL fetch that revision and never the latest, and the pin and the revision SHALL
change in the same release.

#### Scenario: The registry moves on

- **WHEN** the registry publishes a newer `invoice-minimal` and the installed CLI is unchanged
- **THEN** `relkit add pdf-block invoice-minimal` writes the files of the recorded revision, and they compile
  against the pinned `takumi-pdf`

### Requirement: Generated projects point coding agents at the installed docs

Unless `--no-agents` is passed, creation SHALL write `AGENTS.md` at the project root with exactly one block
between `<!-- relkit:start -->` and `<!-- relkit:end -->`, of at most ten lines. The block SHALL point at the
installed docs directory `node_modules/relkit/docs`, not at files in it, SHALL name the `check` command of the
selected package manager, and SHALL NOT be stored in template files. No tool-specific copy such as
`CLAUDE.md` SHALL be written.

#### Scenario: Every template gets the block once

- **WHEN** a project is created from `minimal`, `api`, `agent`, `fullstack` or `tasks`
- **THEN** its `AGENTS.md` holds the marked block exactly once and the result's file list names it

#### Scenario: The opt-out is passed

- **WHEN** a caller passes `--no-agents` to `create-relkit` or `relkit create`
- **THEN** no `AGENTS.md` is written and the creation preview does not list it

#### Scenario: Another package manager is selected

- **WHEN** a caller passes `--package-manager npm`
- **THEN** the block names `npm run check`

### Requirement: An existing AGENTS.md keeps its text

When the staged project already has an `AGENTS.md`, creation SHALL replace only the marked block, or append
the block when the file has none, and SHALL keep all other text byte for byte.

#### Scenario: The template already ships AGENTS.md

- **WHEN** the copied template contains an `AGENTS.md` with other text and an older marked block
- **THEN** only the marked block is replaced, and the other text is kept byte for byte

#### Scenario: The file has no marked block

- **WHEN** the copied template contains an `AGENTS.md` without the markers
- **THEN** the block is appended after a blank line

### Requirement: Scaffolds write names

Every `relkit add` scaffold that writes a descriptor SHALL write it as a named export under its file's
word, without an `id` and without the word for its kind, SHALL write every reference to another
descriptor as a name, and SHALL add the new descriptor to its service by name when the service uses
lists. In a service that uses maps it SHALL keep the map form. A scaffold SHALL NOT change the ID of a
descriptor that exists.

#### Scenario: An event

- **WHEN** `relkit add event order-created --service orders` runs
- **THEN** `events/order-created.event.ts` exports `orderCreated` with no `id`, and its name is
  `orders.orderCreated`

#### Scenario: A function with a cache

- **WHEN** a scaffold writes a function that uses an existing cache
- **THEN** the function declares `cache: ["orders.prices"]` and imports no descriptor

#### Scenario: A service that still uses maps

- **WHEN** a function is added to a service declared with maps
- **THEN** the service keeps its maps, gains the member as before, and `relkit check` passes

### Requirement: A descriptor can be renamed with its references

`relkit rename <kind> <old> <new>` SHALL preview, and with `--write` apply, a rename of one descriptor of
that kind: its file or its `id`, its export, and every reference to its name in the application. It
SHALL refuse a new name that exists or that belongs to another service, and SHALL leave the project
unchanged when any edit fails.

#### Scenario: A function is renamed

- **WHEN** `relkit rename function orders.getOrder orders.fetchOrder --write` runs
- **THEN** the file is `fetch-order.function.ts`, it exports `fetchOrder`, every reference names
  `orders.fetchOrder`, and `relkit check` passes

#### Scenario: Preview

- **WHEN** the command runs without `--write`
- **THEN** it lists the file move and every edit with file and line, and changes nothing

#### Scenario: The new name is taken

- **WHEN** the new name is the name of another descriptor of that kind
- **THEN** the command exits non-zero and names the other descriptor

#### Scenario: Two kinds share a name

- **WHEN** a task and a job are both named `orders.exportOrders` and the command names `task`
- **THEN** only the task and the references to it as a task change

### Requirement: Renaming a durable identity needs consent

When a rename would change a stored ID that data or routing is keyed by (a task, a job, an event, a
cache, a bucket, a channel or a declared error), `relkit rename` SHALL say what is keyed by it and SHALL
apply the rename only with `--accept-identity-change`.

#### Scenario: A task without the flag

- **WHEN** `relkit rename task orders.exportOrders orders.exportAllOrders --write` runs
- **THEN** nothing changes, and the output says that runs, schedules and deduplication are keyed by the
  task's ID and names the flag

#### Scenario: With the flag

- **WHEN** the same command runs with `--accept-identity-change`
- **THEN** the rename is applied and the output repeats what no longer routes to the task

### Requirement: Every deprecated form has a migration

For each authoring form this change deprecates, `relkit migrate` SHALL have a rule that rewrites it to
its replacement, and the upgrade guide SHALL have the section the rule links. What a rule cannot rewrite
SHALL be listed with file and line, and that file SHALL be left as it was.

#### Scenario: The commerce example

- **WHEN** `relkit migrate --write` runs on the commerce example as it was before this change
- **THEN** every descriptor is a named export, every service is in the name form, and `relkit check`
  passes with `check: { deprecated: "error", idFormat: "warn" }`

#### Scenario: A flat provider map

- **WHEN** `relkit migrate --write` runs on an application with `providers: { default: inngest(),
email: resend() }`
- **THEN** each entry is under the category of its adapter, every feature uses the entry it used
  before, and `relkit check` reports no `RELKIT_DEPRECATED_PROVIDER_MAP`

#### Scenario: An agent's model

- **WHEN** one agent declares `model: "default"` and another `model: "default:gpt-5-mini"`
- **THEN** the rule writes `connection: "default"` for the first and
  `connection: "default", model: "gpt-5-mini"` for the second, and each runs on the same entry and
  model

#### Scenario: A reference the rule cannot follow

- **WHEN** a dependency is passed through a variable the rule cannot resolve
- **THEN** the file and line are listed and the file is left as it was

### Requirement: A migration keeps durable identities

A `relkit migrate` rewrite SHALL NOT change the stored ID of a task, job, event, event function, cache,
bucket, channel, error, agent or tool, nor a route ID, a client path, a job's name or an error's public
code; where the name form would change one, the rule SHALL keep its dotted `id` and list it, unless
`--accept-identity-change` is given. The stored ID of any other kind SHALL change only in spelling, to
its name, and the preview SHALL list each change.

#### Scenario: A function moves to its name

- **WHEN** the rule moves the service of `create-order.function.ts`, stored as `orders.create-order`, to
  the name form
- **THEN** the function is stored as `orders.createOrder`, the preview lists the change, and its route
  IDs and client path are the same

#### Scenario: A cache with two words keeps its ID

- **WHEN** the same service has a cache with `id: "orders.rate-limits"`
- **THEN** the rule leaves that `id` and lists it with what is keyed by it

#### Scenario: The developer accepts the change

- **WHEN** `relkit migrate --write --accept-identity-change` runs on that service
- **THEN** the cache is written as `id: "rateLimits"`, stored as `orders.rateLimits`, and the output
  says its earlier entries are no longer reached

#### Scenario: A member key that named the function

- **WHEN** a service exposed an ID-less function under the key `fetchOrder` from `get-order.function.ts`
- **THEN** the rule writes `id: "fetchOrder"` and exports it as `fetchOrder`, so its client path is the
  one it had

#### Scenario: A file word that is not the ID

- **WHEN** `tasks/cleanup-orders.task.ts` declares `id: "orders.cleanup"`
- **THEN** the rule writes `id: "cleanup"` and exports `cleanup`, and the task's runs and schedules keep
  their routing

### Requirement: A migration keeps configuration identities

A `relkit migrate` rewrite SHALL NOT change an entry key of `database`, `cache`, `storage` or
`providers`, a schedule ID, or the entry a feature resolves to. It SHALL change a channel event key only
with `--accept-identity-change`.

#### Scenario: A hyphenated entry key

- **WHEN** `relkit migrate --write` runs on an application with `storage: { "agent-workspace": s3() }`
- **THEN** the key is left as written and listed with what is stored under it

#### Scenario: Providers move into categories

- **WHEN** the rule moves `providers: { default: inngest(), email: resend() }` into categories
- **THEN** the result is `providers: { jobs: { default: inngest() }, email: { email: resend() } }`, and
  every job, agent and email uses the entry it used before

### Requirement: A package project can be created and extended

`create-relkit <directory> --export` SHALL create a package project: a development configuration, one
exported service with its `export.ts`, an entry module that re-exports it, `relkit` as a peer
dependency and the scripts `dev`, `check`, `build` and `test`. `relkit add service <name> --export`
SHALL add another exported service to such a project and re-export it. Both SHALL leave a project that
passes `relkit check` and `relkit build` as written.

#### Scenario: A new package

- **WHEN** `create-relkit relkit-moyasar --export` finishes
- **THEN** `bun run check` and `bun run build` pass in the new directory and `dist/` holds a contract
  for the service `moyasar`

#### Scenario: A second exported service

- **WHEN** `relkit add service subscriptions --export` runs in that project
- **THEN** `src/services/subscriptions/export.ts` exists and the entry module re-exports it

#### Scenario: The flag in an application

- **WHEN** `relkit add service reports --export` runs in a project with no exported service
- **THEN** the service is created with its `export.ts`, and the output says `relkit build` now builds a
  library

### Requirement: An installed export is imported by one command

`relkit add service <name> --from <package>` SHALL write `src/services/<name>/service.ts` with a call to
`importService` that type-checks, bind each requirement (asking when several entries fit), ask for
required props, write a typed stub for each required hook, add the variables to `.env.example` and
write the first migration. `--export <service>` SHALL pick an export when the package has several.
The command SHALL go through the scaffold transaction and SHALL apply no migration.

#### Scenario: A first import

- **WHEN** `relkit add service payments --from relkit-moyasar` runs in an application with one database
  service, three caches and two storage entries
- **THEN** it asks which cache and which storage entry to use, writes `service.ts`, adds the two
  variables to `.env.example`, writes one migration, and prints what to fill in next

#### Scenario: A headless run cannot choose

- **WHEN** the same command runs without a terminal and without `--cache`
- **THEN** it writes nothing and fails, listing the entries that fit

#### Scenario: A required hook

- **WHEN** the export requires the hook `getCustomer`
- **THEN** `service.ts` has a typed `getCustomer` whose handler throws until it is filled in

#### Scenario: The package is not installed

- **WHEN** `--from` names a package that is not installed
- **THEN** the command writes nothing and prints the install command for the project's package manager

#### Scenario: The package exports several services

- **WHEN** `--from` names a package with two exports and `--export` is not given
- **THEN** the command asks which one, or fails listing both when it cannot ask

### Requirement: An import offers its suggested mounts

`relkit add service <name> --from <package>` SHALL offer each mount the contract suggests and SHALL
write an ordinary file for each one accepted. It SHALL mount nothing headless unless a flag asks, and
SHALL overwrite no file and no served method and path.

#### Scenario: A suggested middleware is enabled

- **WHEN** `relkit add service analytics --from @acme/relkit-posthog` runs, the contract suggests
  `track` at `*`, and the developer accepts it at the default path
- **THEN** `src/routes/middleware/analytics-track.middleware.ts` has
  `defineMiddleware("*", "analytics.track")`

#### Scenario: Suggested routes under another prefix

- **WHEN** the contract suggests `POST /webhook` and the developer mounts the routes under `/pay`
- **THEN** `src/routes/pay/webhook/route.ts` names `payments.handleWebhook` and nothing is written under
  `src/routes/payments`

#### Scenario: A headless run mounts nothing unless told

- **WHEN** the command runs without a terminal and without `--middleware`, `--routes` or `--yes`
- **THEN** it writes no mount file and prints the flags that would mount each suggestion

#### Scenario: A mount would overwrite

- **WHEN** a suggested mount's file, or its method and path, already exists
- **THEN** the command asks for another path or prefix, or fails headless before writing anything and
  names the flag

### Requirement: Every export of a package can be imported at once

`relkit add service --from <package> --all` SHALL import every export of the package into a folder
named after the export and SHALL bind siblings to each other.

#### Scenario: Two exports

- **WHEN** `relkit add service --from relkit-moyasar --all` runs
- **THEN** `src/services/moyasar` and `src/services/subscriptions` exist and `subscriptions` is bound to
  `moyasar`

#### Scenario: A missing sibling

- **WHEN** `relkit add service billing --from relkit-moyasar --export subscriptions` runs and no
  folder imports `moyasar`
- **THEN** the command offers to import `moyasar` first

### Requirement: A service's middleware can be mounted later

`relkit add middleware <service>.<word>` SHALL write `src/routes/middleware/<service>-<word>.middleware.ts`
that mounts it at `--path`, else at the contract's suggested path, else at the path it asks for. It
SHALL work for the middleware of any service.

#### Scenario: Enabling analytics after the import

- **WHEN** `relkit add middleware analytics.track --path "/api/*"` runs
- **THEN** the file mounts `analytics.track` at `/api/*` and `relkit check` passes

#### Scenario: An unknown name

- **WHEN** the name is not middleware a service owns
- **THEN** the command writes nothing and lists the middleware that exist

### Requirement: An import is brought up to date after an upgrade

`relkit add service <name> --from <package> --update` SHALL add a stub for each new required prop and
hook to the existing `service.ts`, check the bindings again, offer the suggested mounts that are new in the contract and report what
changed. It SHALL keep
every line the developer wrote.

#### Scenario: A new required hook

- **WHEN** an upgrade adds the required hook `getTaxRate` and `--update` runs
- **THEN** `service.ts` gains a typed `getTaxRate` stub and every existing option is unchanged

#### Scenario: Nothing to do

- **WHEN** `--update` runs and the contract asks for nothing new
- **THEN** the file is not rewritten and the output says the import is up to date

### Requirement: An import can be removed

`relkit remove service <name>` SHALL remove an imported service's folder, its lines in
`.env.example` and the mount files that name only that service, SHALL keep its tables, and SHALL refuse a service that is not an import.
`--drop-tables` SHALL also write a migration that drops the tables.

#### Scenario: An import is removed

- **WHEN** `relkit remove service payments` runs
- **THEN** the folder and the two variables are gone, the tables remain, and the output names every
  application file that still refers to `payments`

#### Scenario: An ordinary service

- **WHEN** `relkit remove service orders` runs and `orders` is not an import
- **THEN** the command changes nothing and says it removes imported services only

### Requirement: A version's changes can be read before installing it

`relkit service diff <name> --to <version>` SHALL compare the installed contract of an import, or of an
exported service in a package, with the contract of `<version>` read from the configured registry,
SHALL group what the application must act on apart from other removals and additions, and SHALL exit 0
and write nothing whatever it finds.

#### Scenario: A new required variable

- **WHEN** `relkit service diff payments --to 1.6.0` runs and 1.6.0 reads `MOYASAR_REGION`
- **THEN** the output lists `MOYASAR_REGION` under what to act on, and no file changes

#### Scenario: A removed function the application calls

- **WHEN** 2.0.0 removes `refund` and an application function lists `payments.refund`
- **THEN** the output lists `refund` under what to act on and names that function

#### Scenario: An unknown version

- **WHEN** `--to` names a version the registry does not have
- **THEN** the command prints the registry's answer and exits non-zero

### Requirement: A contract can be printed

`relkit service info <package>[@<version>]` SHALL print each export's props, hooks, requirements,
variables, entities, public members, events and suggested mounts from its contract, from the installed
package or the registry. Given an import's folder it SHALL also print the import's bindings.

#### Scenario: Before importing

- **WHEN** `relkit service info relkit-moyasar@2.0.0` runs in an application that does not have it
- **THEN** it prints the contract of 2.0.0 and installs nothing

#### Scenario: An import

- **WHEN** `relkit service info payments` runs
- **THEN** it prints the contract of the installed package and the entry each requirement is bound to

### Requirement: An import warns about missing provenance

`relkit add service --from` and `--update` SHALL print one warning when the installed version has no
provenance attestation or the registry cannot tell, and SHALL NOT block or change anything because of it.

#### Scenario: No provenance

- **WHEN** `relkit add service payments --from relkit-moyasar` installs a version without provenance
- **THEN** the import completes and the output has one warning naming the package and version

### Requirement: The library build is part of the CLI contract

`relkit build` SHALL build a library in a project with an exported service and a server otherwise, and
SHALL say which it built. The CLI
reference SHALL document the build, the new `add service` flags, `add middleware`, `service diff`, `service info` and `remove
service`.

#### Scenario: A library build

- **WHEN** `relkit build` runs in a package project
- **THEN** the output says it built a library and `.relkit/build` holds no server

### Requirement: The first notification prepares the project

`relkit add notification` SHALL write the descriptor, with `input` and `content` and no other option unless
a flag asks for one, and, when the application has no notifications service, the service without options and
its route files. It SHALL write no route for a function that is for handlers. It SHALL say that a migration
has to be created and SHALL NOT create or apply one. `--service-folder` SHALL choose the folder,
`notifications` by default.

#### Scenario: No route for groups

- **WHEN** the first notification is added
- **THEN** no route file names `addToGroup`, `removeFromGroup` or `removeUser`

#### Scenario: The first one

- **WHEN** `relkit add notification order-shipped --service orders` runs in an application with sign-in
- **THEN** the project passes `relkit check` as written, and the output names `relkit db migrate create`

#### Scenario: The second one

- **WHEN** another notification is added
- **THEN** only its descriptor is written

#### Scenario: The folder is taken

- **WHEN** the application has its own service in `src/services/notifications`
- **THEN** the command writes nothing and names `--service-folder`

### Requirement: Add notification can add the push entry

`--provider fcm|onesignal` SHALL add the adapter package and an entry of `providers.push`, and SHALL turn push
on in the new descriptor. The names SHALL come from one table of shipped adapters. For an adapter that
declares `identity` it SHALL also write the route of `getPushIdentity`.

#### Scenario: With OneSignal

- **WHEN** `relkit add notification order-shipped --service orders --provider onesignal` runs
- **THEN** the project has the route `POST /notifications/push/identity`, passes `relkit check` as written,
  and `relkit dev` starts without a OneSignal variable

#### Scenario: With Firebase

- **WHEN** `relkit add notification order-shipped --service orders --provider fcm` runs
- **THEN** `relkit.config.ts` has `providers: { push: { default: fcm() } }`, and `relkit dev` starts without
  a Firebase variable

#### Scenario: A prepared adapter

- **WHEN** `--provider novu` is given
- **THEN** the command fails and lists the adapters that exist
