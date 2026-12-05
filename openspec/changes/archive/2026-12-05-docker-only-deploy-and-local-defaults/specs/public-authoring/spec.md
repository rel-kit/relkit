# public-authoring Delta

## ADDED Requirements

### Requirement: Feature connections are typed by the application's entries

The generated context registry SHALL carry the entry names of the application per kind. `connection` in
`defineCache`, `defineBucket`, `defineChannel`, `defineEvent`, `defineEventFunction`, `defineJob` and the Drizzle
service, and `model` and `state` in `defineAgent`, SHALL accept only the names that can serve that feature.
Where the registry carries no names, any string SHALL be accepted.

#### Scenario: Names are suggested

- **WHEN** a developer asks for suggestions inside the quotes of `connection` in a bucket of an application with two `storage` entries
- **THEN** the editor offers both keys

#### Scenario: A wrong name

- **WHEN** `connection` names an entry the application does not declare
- **THEN** type-checking reports one error on that property

#### Scenario: No registry

- **WHEN** a descriptor is defined where no generated registry declares names
- **THEN** any string is accepted as `connection`

### Requirement: One picker prop and unchanged signatures

`profile`, `service` and `stateProfile` SHALL NOT exist on features after the removal. The `define…` functions
SHALL keep one options object.

#### Scenario: A removed prop

- **WHEN** a bucket is defined with `profile` after the removal
- **THEN** type-checking reports one error on that key and names `connection`

## MODIFIED Requirements

### Requirement: defineApp is the canonical application contract

`defineApp` SHALL remain the sole immutable application configuration constructor. It SHALL accept `database`, `cache`, `storage` and `providers`, each an object of named entries, and environment, telemetry, server, Inspector and check options. `inspector: true` SHALL equal `inspector: { enabled: true }`. It SHALL NOT accept `compatibility`.

#### Scenario: Direct cache binding is authored

- **WHEN** an application declares `cache: { default: redis() }`
- **THEN** type inference retains the Redis adapter contract and normalization creates the entry `default`

#### Scenario: Multiple cache bindings are authored

- **WHEN** `cache` is a map containing `requests` and `timeline`
- **THEN** logical cache descriptors can select either entry and no environment-specific provider branch is needed

#### Scenario: The legacy jobs switch is authored

- **WHEN** an application declares `compatibility: { legacyJobs: true }`
- **THEN** type checking and `relkit check` reject the key

#### Scenario: Inspection is explicitly enabled
- **WHEN** defineApp includes inspector with enabled true and omits connection
- **THEN** it selects only a development bridge on 127.0.0.1 with OS-selected port 0, without starting or requiring the UI/store

#### Scenario: Legacy UI port is supplied
- **WHEN** configuration supplies inspector.port
- **THEN** validation rejects it with guidance to use connection.host/connection.port for the bridge and standalone command settings for UI port 3210

## REMOVED Requirements

### Requirement: Default profiles are typed by the application's own providers

**Reason**: `defaults` is removed; the entry `default`, or the only entry of a kind, is used.

**Migration**: Rewrite by hand; the changelog shows the new form.

### Requirement: Descriptor profiles are typed by the application's providers

**Reason**: Replaced by "Feature connections are typed by the application's entries".

**Migration**: Rewrite by hand; the changelog shows the new form.
