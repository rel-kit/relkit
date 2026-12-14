# Provider Bindings Specification

## Purpose

Defines the portable provider protocol that selects, configures, materializes, validates, and tests capability bindings independently from application hosting and handler-visible environment values.

## Requirements

### Requirement: Provider authoring is pure and serializable

Adapter and entry constructors SHALL synchronously return immutable branded descriptors without reading environment values, loading runtime implementations, opening sockets, starting containers, constructing SDK clients, or performing other I/O.

#### Scenario: Application configuration is evaluated

- **WHEN** a configuration declares `database: { default: postgres() }`, `cache: { default: redis() }` and `storage: { default: s3() }`
- **THEN** evaluation produces only frozen value-free descriptors and no integration runtime is started

### Requirement: Direct bindings and profile maps normalize deterministically

Named entries of the application stores SHALL normalize to capability profiles, one profile per key. An explicit selection SHALL outrank the profile `default`, and a sole profile SHALL be used without a selection. Old and new configuration spellings SHALL conflict rather than silently override.

#### Scenario: Two cache servers are declared

- **WHEN** `cache` contains `requests` and `timeline` profiles and a logical cache selects `timeline`
- **THEN** compilation links that logical cache only to the `timeline` physical binding

#### Scenario: Multiple profiles lack a selection

- **WHEN** a capability has multiple profiles and its logical descriptor selects none and no profile is keyed `default`
- **THEN** compilation fails with a diagnostic naming the capability, logical descriptor, and available profiles

### Requirement: Job binding changes apply only to new acceptance

Service clients SHALL be isolated per application/environment/service generation. Credentials and runtime instances SHALL not share mutable global defaults. Retained runs SHALL keep the original binding and supported locator-verification keys; removal, resource shrinking or retention changes SHALL expose impact and block unsafe retirement.

#### Scenario: Same provider different credentials

- **WHEN** two configured jobs services use one provider with different credentials
- **THEN** every operation and callback remains scoped to its own service generation

#### Scenario: Retired service referenced by history

- **WHEN** a removal would make a retained run unroutable
- **THEN** retirement is blocked until an explicit drain/retention decision resolves the impact

### Requirement: Connection fields and behavior fields are independent

Each adapter SHALL declare its connection contract separately from behavior configuration; infrastructure and local outputs SHALL satisfy only declared connection fields, and authored values that conflict with authoritative outputs SHALL be rejected unless the contract marks them as fallbacks.

#### Scenario: S3 behavior survives materialization

- **WHEN** `aws(s3({ signedUrlTtlSeconds: 900 }), { versioning: true })` is materialized
- **THEN** AWS outputs supply endpoint, bucket, region, and access while the adapter retains the authored signed-URL behavior

### Requirement: Features and access are binding metadata

Adapters SHALL declare supported features; logical resources SHALL declare required features; compilation SHALL reject incompatible selections. Access policy SHALL belong to the binding or infrastructure operation rather than adapter behavior options.

#### Scenario: Logical cache requires atomic increment

- **WHEN** a selected cache adapter lacks `atomicIncrement`
- **THEN** compilation fails before runtime construction with the logical resource, profile, and missing feature

#### Scenario: Connected service uses external identity

- **WHEN** a connected binding relies on credentials or workload identity supplied outside RelKit
- **THEN** deployment wires its declared runtime values but creates no resource or implicit access grant

### Requirement: Integration resolution is static and verifiable

A branded constructor SHALL supply an integration ID owned by its installed package; generated runtime references SHALL resolve through that package's exports map, remain inside its package root, report matching capability/adapter/protocol identities, reject duplicates, record package version and export provenance, and be ordered deterministically.

#### Scenario: Runtime export reports another identity

- **WHEN** a selected runtime module reports an integration, capability, adapter, or protocol version different from its plan entry
- **THEN** build or activation fails before application traffic

#### Scenario: Integration package is installed

- **WHEN** an application installs and selects an integration package
- **THEN** that package is treated as trusted executable code while RelKit validates identity and compatibility without claiming to sandbox it

#### Scenario: Adapter runs outside the workspace

- **WHEN** a selected integration runs in a workspace, isolated installation or package-runner invocation
- **THEN** resolution starts at the consuming application for the adapter and at the correct selected-adapter context for its peers, respects exports including hidden package.json, and never substitutes CLI-cache or workspace-hoisted packages

### Requirement: Provider replacement is explicit in tests

The test harness SHALL accept binding replacements by capability and profile, and the production registry SHALL never replace a configured adapter because an environment is named `test`, `development`, or `production`.

#### Scenario: Test replaces one cache profile

- **WHEN** a test supplies a fake for `cache.requests`
- **THEN** only that binding is replaced and every other required real binding must be explicitly configured or replaced

### Requirement: Scaffolding discovers and reuses compatible profiles

Add planning SHALL inspect canonical application and source declarations to discover services, public members, events, tools, prompts, model profiles, and compatible provider profiles. A unique or configured compatible profile SHALL be reused before a documented first-party default is created.

#### Scenario: Compatible cache profile exists

- **WHEN** a cache is added and the application has one compatible configured cache profile
- **THEN** the new cache uses that profile without adding a duplicate integration or profile

### Requirement: Local provider domain dependencies are replaceable

The local providers of `relkit/providers-local` SHALL be used only by the fakes of `@relkit/testing`, and SHALL NOT be selectable by an application. Their operations SHALL support deterministic dependency substitution within the provider lifetime while preserving existing synchronous queries, Promise APIs, public error constructors and codes, namespaces, capability declarations, and immutable results.

#### Scenario: Provider runs with test storage and clock

- **WHEN** local provider domain operations receive deterministic storage and clock implementations
- **THEN** operations use those implementations without acquiring hidden production authority

#### Scenario: An application selects a local provider

- **WHEN** an application imports a local provider from `relkit/providers-local` into `defineApp`
- **THEN** type checking and `relkit check` reject it and name the store key to use

### Requirement: Dependency requirements are capability and phase specific

Integration declarations SHALL expose serializable package, supportedRange, installSection, capabilities and phases requirements through the existing integration mechanism. Validation SHALL include only selected capabilities in check, build, runtime or deploy phases and SHALL NOT scan every installed package or activate unused registrations.

#### Scenario: Redis package advertises an unused capability

- **WHEN** only Redis cache is selected and its agent-state peer is absent
- **THEN** cache validates and runs without loading or requiring agent-state execution

#### Scenario: Deployment SDK is absent during runtime startup

- **WHEN** only deployment requires that SDK
- **THEN** runtime startup does not require it while selected deployment validation does

### Requirement: Selected requirements fail accurately before readiness

Check, build and startup SHALL validate selected requirements before promising readiness. Diagnostics SHALL distinguish missing package, unsupported version, unsupported protocol and installed-module initialization failure, preserve original causes, and identify capability, source when known, package, required range, installed version and package-manager-specific install action.

#### Scenario: Several selected requirements are missing

- **WHEN** static discovery safely identifies multiple absent peers
- **THEN** one report aggregates those requirements without network access or manifest/lockfile mutation

#### Scenario: Installed SDK fails initialization

- **WHEN** a compatible selected SDK fails due to credentials, configuration or an absent nested dependency
- **THEN** its original initialization cause is retained instead of incorrectly reporting the selected SDK as uninstalled

#### Scenario: Selected package changes after preparation

- **WHEN** a selected peer is removed or upgraded after a successful preparation
- **THEN** startup rejects stale dependency validation before readiness

### Requirement: Requirement diagnostics never implicitly install

Imports, requests, check, dev, build and startup SHALL NOT download or install dependencies. Interactive scaffold/add SHALL preview explicit installation changes using the project's package manager and preserve lockfiles and noninteractive behavior.

#### Scenario: Creator runs through npx in a Bun project

- **WHEN** missing requirements need an installation command
- **THEN** guidance uses the project's detected package manager and npx invocation alone does not select npm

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

### Requirement: Test replacements use the configuration's keys

The test harness SHALL accept replacements keyed as the application's configuration is: by the
configuration key (`database`, `cache`, `storage`, `providers`) and the entry's name. It SHALL accept
`fakes: "all"`, which gives every entry that has a test fake that fake, and SHALL expose each fake at
`app.fakes.<key>.<entry>`. A replacement SHALL still be explicit: without `fakes` and without a
replacement, a binding that cannot start SHALL fail the test start.

#### Scenario: Every fake

- **WHEN** a test starts the application with `fakes: "all"`
- **THEN** every store and provider entry is its fake, and `app.fakes.storage.assets` is the fake of the
  entry `storage.assets`

#### Scenario: One entry of the test's own

- **WHEN** a test passes `fakes: "all"` and `replace: { storage: { assets: myFake } }`
- **THEN** `storage.assets` is `myFake` and every other entry is its fake

#### Scenario: Nothing is asked for

- **WHEN** a test passes neither option and a configured binding cannot start
- **THEN** test startup fails with the binding's identity

#### Scenario: The earlier keys

- **WHEN** a test passes `providers: { bucket: { assets: fake } }`, keyed by capability
- **THEN** it works as before with a deprecation warning that names `replace`

#### Scenario: The earlier switch

- **WHEN** a test passes `resourceProviders: "fake"`
- **THEN** it works as before with a deprecation warning that names `fakes: "all"`

#### Scenario: An entry without a fake

- **WHEN** `fakes: "all"` meets an entry whose adapter has no test fake
- **THEN** test startup fails and names the entry and `replace`

### Requirement: Provider fakes follow the category

For an entry of a `providers` category, a replacement and its fake SHALL be addressed with the category:
`replace.providers.<category>.<entry>` and `app.fakes.providers.<category>.<entry>`. An application that
keeps the flat `providers` map SHALL be addressed as it is written, `providers.<entry>`.

#### Scenario: A provider entry in a category

- **WHEN** a test passes `fakes: "all"` and `replace: { providers: { email: { marketing: myFake } } }`
- **THEN** `providers.email.marketing` is `myFake`, and `app.fakes.providers.email.transactional` is the
  fake of the other email entry

#### Scenario: The flat map

- **WHEN** the application keeps `providers: { email: resend() }` and a test passes `fakes: "all"`
- **THEN** that entry's fake is at `app.fakes.providers.email`
