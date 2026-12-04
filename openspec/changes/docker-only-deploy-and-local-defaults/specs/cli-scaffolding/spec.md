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
