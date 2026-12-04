# developer-documentation Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Landing page presents local-to-cloud integrations

The landing page SHALL reuse its component and visual system while leading with the agreed
positioning sentence, an executable example, the Inspector and `relkit mcp`, and the path from local
development to a Docker image, with links to the Why RelKit page and the guides.

#### Scenario: New developer evaluates RelKit

- **WHEN** the landing page is rendered on desktop or narrow viewport
- **THEN** the developer sees the positioning sentence, the local-to-Docker path and links to Why
  RelKit and the guides, without encountering removed APIs

### Requirement: Template skill covers deployment

The agent skill shipped with templates SHALL include the steps to build and run the Docker image.

#### Scenario: Agent deploys an app

- **WHEN** a coding agent reads the template skill
- **THEN** it finds `relkit docker`, the needed variables and the host needs

## REMOVED Requirements

### Requirement: Documentation teaches the complete integration workflow

**Reason**: Replaced by "Documentation teaches one configuration for development and production".

**Migration**: See the new requirement.

### Requirement: Production and deployment guides

**Reason**: Replaced by "Deployment and production guides".

**Migration**: See the new requirement.
