# cli-scaffolding Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Supported non-interactive options

The generator SHALL resolve template `minimal|api|agent|fullstack|tasks`, install, Git, examples,
directory, empty-directory override, package manager, `--strict` and JSON flags, and SHALL expose no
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

### Requirement: Add covers backends and exporters

`relkit add` SHALL add the entry a new feature needs (in `database`, `cache`, `storage` or `providers`) and
telemetry exporters as transactional edits, and SHALL reuse an entry that exists.

#### Scenario: Add the Postgres backend

- **WHEN** a developer runs `relkit add jobs --provider postgres`
- **THEN** a Postgres `database` entry, its dependency and the environment example are added, unless the entry exists, and `relkit check` passes, or
  every change is rolled back

### Requirement: Service bundles are deterministic and coherent

`add service` without a mode SHALL create a service and one public example function. Repeated `--include` values SHALL select a custom bundle. `--full` SHALL atomically create the documented domain artifacts and route, wire their service, error, event, consumer, job, tool, prompt, agent, and route relationships, and add usable fallback profiles without prompting for integrations.

#### Scenario: Full service has no configured profiles

- **WHEN** a full bundle is added to a project without compatible profiles
- **THEN** it adds `database`, `cache` and `storage` entries and an OpenAI model in `providers` using `gpt-5-mini`, then warns about `OPENAI_API_KEY`

#### Scenario: Full service is planned

- **WHEN** the target project already contains any colliding file, identifier, export, service member, route method, profile, environment name, script, or package declaration
- **THEN** the entire request fails before mutation and no bundle subset is written

### Requirement: Packed task projects work without repository source

Generated task projects SHALL contain published dependencies, config, task/job/domain source, submission route, generated-client use, tests, safe env examples, a `compose.yaml` with one Postgres service, README and dev/check/test/typecheck/build/start scripts. Their config SHALL declare `database: { default: postgres() }`, so jobs and schedules run on Postgres with no job service and no account. Examples SHALL retain run IDs and idempotency keys for recovery and use simulated business services. A restart on Postgres SHALL preserve accepted work; existing minimal/api/agent templates SHALL remain valid.

#### Scenario: Fresh packed installation

- **WHEN** a new directory installs the packed release and follows its README, which runs `docker compose up -d` before `relkit dev`
- **THEN** generation, checks, job execution on Postgres, watch and restart succeed, and explicitly enabled/separately run Inspector succeeds without unpublished exports or paid APIs

#### Scenario: Tests need no service

- **WHEN** the generated project's tests run with no service started
- **THEN** they pass on the test fakes

## REMOVED Requirements

### Requirement: Local service commands are explicit

**Reason**: RelKit manages no containers.

**Migration**: Run `relkit docker`, then `docker compose up -d`; the connection variables are in `.env.local`.

### Requirement: Doctor validates integrations and local prerequisites

**Reason**: Replaced by "Doctor validates integrations and connection names".

**Migration**: See the new requirement.

### Requirement: Jobs CLI and artifact scaffolding use the shared contract

**Reason**: Replaced by "Jobs commands and scaffolds use the shared contract".

**Migration**: See the new requirement.
