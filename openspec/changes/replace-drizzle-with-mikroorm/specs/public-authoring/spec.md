# public-authoring Delta

## MODIFIED Requirements

### Requirement: Service and integration factories are immutable public descriptors

The public API SHALL provide `defineService`, `defineServiceRoutes`, `defineDatabase`, `defineEntity`, `defineView`, and `defineBetterAuthService` with inferred immutable types and SHALL reject removed service middleware, eager data-model, Drizzle service and model, and Better Auth adapter forms.

#### Scenario: Removed authoring API is used

- **WHEN** application source uses `defineServiceMiddleware`, `defineDataModel`, `defineDrizzleService`, `defineModel`, or `betterAuthAdapter`
- **THEN** type checking or compilation fails and the diagnostic or the changelog identifies the replacement

### Requirement: Feature connections are typed by the application's entries

The generated context registry SHALL carry the entry names of the application per kind. `connection` in
`defineCache`, `defineBucket`, `defineChannel`, `defineEvent`, `defineEventFunction`, `defineJob` and
`defineDatabase`, and `model` and `state` in `defineAgent`, SHALL accept only the names that can serve that
feature. Where the registry carries no names, any string SHALL be accepted.

#### Scenario: Names are suggested

- **WHEN** a developer asks for suggestions inside the quotes of `connection` in a bucket of an application with two `storage` entries
- **THEN** the editor offers both keys

#### Scenario: A wrong name

- **WHEN** `connection` names an entry the application does not declare
- **THEN** type-checking reports one error on that property

#### Scenario: No registry

- **WHEN** a descriptor is defined where no generated registry declares names
- **THEN** any string is accepted as `connection`

#### Scenario: The database service takes a database entry

- **WHEN** an application declares `database: { default: postgres(), documents: mongo() }` and a
  `defineDatabase` sets `connection`
- **THEN** the editor offers `default` and `documents`, and a `cache` or `storage` key is a type error
