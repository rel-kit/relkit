# Spec Delta

## ADDED Requirements

### Requirement: Exports and imports are discovered like other descriptors

The compiler SHALL treat a file that calls `exportService` or `importService` as a descriptor candidate
and SHALL evaluate it in the controlled child process. It SHALL read an imported service's members from
what `importService` returns and SHALL NOT scan a package's files for descriptors.

#### Scenario: An import is found

- **WHEN** `src/services/payments/service.ts` calls `importService`
- **THEN** the file is evaluated and the service `payments` is in the graph

#### Scenario: A package that is installed and not imported

- **WHEN** a package with exported services is installed and no `service.ts` imports it
- **THEN** the graph has none of its members

### Requirement: Imported members are graph nodes that record their package

Each member of an imported service SHALL be a graph node of its own kind, named `<folder>.<word>`, with
the exposure the export gives it, and SHALL record the package, its version, the export and the
member's name in the package. The same graph SHALL be produced on every run for the same sources and
installed versions.

#### Scenario: A function of an import

- **WHEN** `payments` imports the export `moyasar` of `relkit-moyasar` 1.2.0
- **THEN** the graph has the function `payments.createPayment`, public, recording `relkit-moyasar`,
  `1.2.0`, `moyasar` and `moyasar.createPayment`

#### Scenario: An internal member of the export

- **WHEN** an application function lists an internal function of the import
- **THEN** `relkit check` fails with `RELKIT_DEPENDENCY_PRIVATE`

### Requirement: Hook implementations are graph nodes

Each hook an import implements SHALL be a graph node of kind `hook`, named `<folder>.<hook>`, with an
edge for each dependency its implementation declares and an edge from every member of the import that
lists the hook.

#### Scenario: A hook that reads a database

- **WHEN** `getCustomer` in the import `payments` declares `databases: ["database"]`
- **THEN** the graph has the hook `payments.getCustomer` with an edge to the database service

### Requirement: The registry lists hooks, imports and database drivers

The generated context registry SHALL list, by name, every hook, every middleware a service owns, every import with the export it
mounts,
and the driver of every database service, so the option types of `importService` and the sibling
binding resolve without a file generated per import.

#### Scenario: A second database service is added

- **WHEN** the application adds a database service on SQLite and the project is checked
- **THEN** an import that supports SQLite offers that service's name for its `database` key

#### Scenario: An import is removed

- **WHEN** the folder of an import is deleted and the project is checked
- **THEN** its names are gone from the registry and every reference to them is a type error

### Requirement: A check of an application with imports is not served from a stale cache

The cached result of a check SHALL be used only when the name, version and contract of every imported
package are the same as when it was stored.

#### Scenario: A package is upgraded

- **WHEN** `relkit check` succeeds, an imported package is upgraded and no application file changes
- **THEN** the next `relkit check` evaluates the project again
