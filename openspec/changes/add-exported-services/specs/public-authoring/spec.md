# Spec Delta

## ADDED Requirements

### Requirement: Hooks are a dependency kind

`dependencies` SHALL accept `hooks`, a list of hook names, on every descriptor that accepts
`dependencies`, and the handler context SHALL expose each listed hook as
`context.hooks.<service>.<name>`, a function from the hook's input to a promise of its output. A hook
SHALL be reachable only from the service that declares it. The kind SHALL be Labs.

#### Scenario: A hook that is not listed

- **WHEN** a handler calls `context.hooks.moyasar.getCustomer` without listing it
- **THEN** type-checking reports that `hooks` is not on the context

#### Scenario: A hook of another service

- **WHEN** a function of `orders` lists `"moyasar.getCustomer"`
- **THEN** `relkit check` fails with `RELKIT_DEPENDENCY_PRIVATE`

### Requirement: Props are read from the context

The handler context of a function, task, job, event function and route of a service declared with
`exportService` SHALL carry `props`, the validated values of the export's `props` schema. In every
other service `props` SHALL NOT be on the context.

#### Scenario: A route reads a prop

- **WHEN** a route of an exported service reads `relkit.props.callbackUrl`
- **THEN** it has the type the schema gives it

#### Scenario: An ordinary service

- **WHEN** a function of a service without `export.ts` reads `context.props`
- **THEN** type-checking reports that `props` does not exist

## MODIFIED Requirements

### Requirement: File-system route authoring

Application HTTP routes SHALL be exported from `src/routes/**/route.ts`, either as the named export
`routes` holding a route map or as named HTTP methods, SHALL derive their path and method from source
structure, SHALL retain explicit stable route IDs, and SHALL allow multiple methods in one file. A
service declared with `exportService` SHALL also be able to hold route files under its own
`routes/**/route.ts`, whose paths derive from that folder and are served under the service's base path.

#### Scenario: Multi-method route file is authored

- **WHEN** one `route.ts` exports `GET` and `PATCH` route descriptors
- **THEN** both descriptors use the file-derived path, preserve their explicit IDs, and compile as distinct method/path operations

#### Scenario: Dynamic and catch-all segments are authored

- **WHEN** route files contain `[id]`, `[...parts]`, or `[[...parts]]` directory segments
- **THEN** their target inputs receive a string, non-empty string array, or optional string array respectively

#### Scenario: Legacy route file is authored

- **WHEN** a project exports a route from `*.route.ts`, has a default export, or supplies `method` or `path`
- **THEN** compilation fails with a source-located migration diagnostic and a minimal corrected example

#### Scenario: A route map is exported

- **WHEN** one `route.ts` has `export const routes = defineRoutes({ GET: …, PATCH: … })`
- **THEN** both methods use the file-derived path and compile as distinct method/path operations

#### Scenario: A map and named methods in one file

- **WHEN** a `route.ts` exports `routes` and also exports a named method
- **THEN** compilation fails with a diagnostic that names both and asks for one form

#### Scenario: A route file inside an exported service

- **WHEN** the exported service `moyasar` has `routes/webhook/route.ts` and its base path is `/moyasar`
- **THEN** the route compiles as `/moyasar/webhook`

#### Scenario: A route file inside an ordinary service

- **WHEN** a service without `export.ts` has `routes/webhook/route.ts`
- **THEN** compilation fails with the existing diagnostic that asks to move it to `src/routes`
