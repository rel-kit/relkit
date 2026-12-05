# provider-bindings Delta

## ADDED Requirements

### Requirement: Development and production use the same connections

`relkit dev` and a production server SHALL resolve every store connection from its named variables, and
SHALL NOT replace a connection with a local one in any mode. A missing required variable SHALL keep the
server not ready with `RELKIT_PROVIDER_ENV_MISSING`, listing every store and missing name. A connection with
only some required variables set SHALL fail with `RELKIT_PROVIDER_ENV_INCOMPLETE`.

#### Scenario: Development without its variable

- **WHEN** `relkit dev` starts with the `cache` entry `default: redis()` and no `REDIS_URL`
- **THEN** it does not become ready, names `REDIS_URL`, `relkit docker` and `docker compose up -d`, and creates no local state

#### Scenario: Configuration is partial

- **WHEN** only `S3_ENDPOINT` of the S3 names is set
- **THEN** startup fails and names the missing variables, not their values

#### Scenario: Built server runs without its variables

- **WHEN** a production build starts with `NODE_ENV=development` and no `DATABASE_URL`
- **THEN** it stays not ready and names `DATABASE_URL`

### Requirement: A connection has one variable name

A connection SHALL read the variable its entry key gives, or the one its option names, and no other. The
`RELKIT_POSTGRES_URL` override SHALL NOT be read.

#### Scenario: Only the old Postgres override is set

- **WHEN** `RELKIT_POSTGRES_URL` is set and `DATABASE_URL` is not
- **THEN** the application does not become ready and names `DATABASE_URL`

### Requirement: Bindings have one connected source

A configured adapter SHALL represent a connected service. `docker`, local, infrastructure, `connect`,
`connection` and `provision` sources SHALL NOT exist.

#### Scenario: A removed source

- **WHEN** an application wraps an adapter in `docker()` after the removal
- **THEN** type checking and `relkit check` reject it and name the replacement

### Requirement: Binding values resolve in one order

Binding resolution SHALL use the named runtime value, then the adapter default. Diagnostics SHALL identify
the binding and missing field without exposing resolved secret values.

#### Scenario: Required value is absent

- **WHEN** a required named runtime value is absent
- **THEN** startup fails with the binding ID and value name and chooses no other profile

### Requirement: Application environment and binding-only values stay separate

Handler-visible application environment contracts SHALL resolve globally and populate `ctx.env`; named
values authored inside integration options SHALL resolve only for their binding and SHALL NOT satisfy, weaken,
or fabricate application environment fields with the same name.

#### Scenario: A binding value does not satisfy the environment

- **WHEN** Redis names `CACHE_URL`, it is set, and the application environment declares another missing field
- **THEN** Redis connects while the missing application field still prevents readiness

#### Scenario: Two entries reuse a value name

- **WHEN** two entries both name `CACHE_URL`
- **THEN** both receive it and the value does not enter `ctx.env`

### Requirement: Scaffolded stores are secret-safe and need no edits

The CLI SHALL scaffold only known first-party integrations. It SHALL merge imports, stores, environment
declarations, blank `.env.example` entries, dependencies and scripts without resolving or writing secret values,
and SHALL NOT add a required application environment field for a name only a binding uses.

#### Scenario: Cache is added

- **WHEN** a cache is added to an application without a cache store
- **THEN** the plan adds the `cache` entry `default: redis()`, and `check` and `build` succeed without editing it

#### Scenario: Connected provider needs a credential

- **WHEN** a connected first-party provider profile is created
- **THEN** the source references a named environment value and `.env.example` contains only a blank placeholder

### Requirement: Store choices in scaffolding are constrained

Cache scaffolding SHALL support Redis, bucket scaffolding S3, and jobs and events Postgres or a listed job
service.

#### Scenario: Removed provider is requested

- **WHEN** a Docker, local, AWS or Cloudflare source is requested
- **THEN** planning returns a usage failure before files or package metadata are changed

## MODIFIED Requirements

### Requirement: Provider authoring is pure and serializable

Adapter and entry constructors SHALL synchronously return immutable branded descriptors without reading environment values, loading runtime implementations, opening sockets, starting containers, constructing SDK clients, or performing other I/O.

#### Scenario: Application configuration is evaluated

- **WHEN** a configuration declares `database: { default: postgres() }`, `cache: { default: redis() }` and `storage: { default: s3() }`
- **THEN** evaluation produces only frozen value-free descriptors and no integration runtime is started

### Requirement: Local provider domain dependencies are replaceable

The local providers of `relkit/providers-local` SHALL be used only by the fakes of `@relkit/testing`, and SHALL NOT be selectable by an application. Their operations SHALL support deterministic dependency substitution within the provider lifetime while preserving existing synchronous queries, Promise APIs, public error constructors and codes, namespaces, capability declarations, and immutable results.

#### Scenario: Provider runs with test storage and clock

- **WHEN** local provider domain operations receive deterministic storage and clock implementations
- **THEN** operations use those implementations without acquiring hidden production authority

#### Scenario: An application selects a local provider

- **WHEN** an application imports a local provider from `relkit/providers-local` into `defineApp`
- **THEN** type checking and `relkit check` reject it and name the store key to use

### Requirement: Direct bindings and profile maps normalize deterministically

Named entries of the application stores SHALL normalize to capability profiles, one profile per key. An explicit selection SHALL outrank the profile `default`, and a sole profile SHALL be used without a selection. Old and new configuration spellings SHALL conflict rather than silently override.

#### Scenario: Two cache servers are declared

- **WHEN** `cache` contains `requests` and `timeline` profiles and a logical cache selects `timeline`
- **THEN** compilation links that logical cache only to the `timeline` physical binding

#### Scenario: Multiple profiles lack a selection

- **WHEN** a capability has multiple profiles and its logical descriptor selects none and no profile is keyed `default`
- **THEN** compilation fails with a diagnostic naming the capability, logical descriptor, and available profiles

## REMOVED Requirements

### Requirement: Binding source forms are concise and exclusive

**Reason**: Replaced by "Bindings have one connected source".

**Migration**: See the new requirement.

### Requirement: Binding configuration has one precedence order

**Reason**: Replaced by "Binding values resolve in one order".

**Migration**: See the new requirement.

### Requirement: Application environment and binding values remain distinct

**Reason**: Replaced by "Application environment and binding-only values stay separate".

**Migration**: See the new requirement.

### Requirement: First-party profile edits remain secret-safe

**Reason**: Replaced by "Scaffolded stores are secret-safe and need no edits".

**Migration**: See the new requirement.

### Requirement: Resource provider choices are constrained and deterministic

**Reason**: Replaced by "Store choices in scaffolding are constrained".

**Migration**: See the new requirement.

### Requirement: Local provider coordination preserves durable semantics

**Reason**: No application runs a local provider; the test fakes run inside one test process.

**Migration**: Keep jobs and events on a Postgres `database` entry or a job service.

### Requirement: TJ-003 Public jobs service configuration

**Reason**: `jobs` and `defaults.jobs` are removed; jobs use `database` or a job service in `providers`.

**Migration**: Rewrite by hand; the changelog shows the new form.
