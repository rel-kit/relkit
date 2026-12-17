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

The handler context of a function, task, job, event function and middleware of a service declared with
`exportService` SHALL carry `props`, the validated values of the export's `props` schema. In every
other service `props` SHALL NOT be on the context.

#### Scenario: Middleware reads a prop

- **WHEN** middleware of an exported service reads `relkit.props.ignorePaths`
- **THEN** it has the type the schema gives it

#### Scenario: An ordinary service

- **WHEN** a function of a service without `export.ts` reads `context.props`
- **THEN** type-checking reports that `props` does not exist

### Requirement: A service can own middleware

`defineMiddleware(options)` without a path SHALL define middleware owned by the service whose
`middleware/` folder holds the file, named `<service>.<word>` after its export, and `defineService`
SHALL accept `middleware`, the list of those names. Its `dependencies` SHALL reach the members of its
own service as a function's do. It SHALL run only where a middleware file mounts it. The form SHALL be
Labs.

#### Scenario: Owned middleware calls its own function

- **WHEN** `src/services/posthog/middleware/track.middleware.ts` exports `track` with
  `dependencies: { functions: ["posthog.capture"] }` and `posthog` lists `middleware: ["posthog.track"]`
- **THEN** it compiles as `posthog.track` and `relkit.functions.posthog.capture` is typed in its handler

#### Scenario: Middleware without a path outside a service

- **WHEN** `src/routes/middleware/track.middleware.ts` calls `defineMiddleware({ handler })`
- **THEN** compilation fails and asks for a path or a move into a service's `middleware/` folder

#### Scenario: Not listed by its service

- **WHEN** a service's `middleware/` folder exports `track` and `defineService` does not list it
- **THEN** `relkit check` fails and names the `middleware` list

### Requirement: Middleware is mounted by name

`defineMiddleware(path, name)` SHALL mount the middleware a service owns under that name at `path`.
The name SHALL be typed from the registry, and `http.from` SHALL read the data the named middleware
provides. The handler and options forms SHALL stay valid.

#### Scenario: A wrong name

- **WHEN** a middleware file has `defineMiddleware("*", "analytics.trak")`
- **THEN** type-checking reports the name and `relkit check` fails with `RELKIT_MISSING_TARGET`

#### Scenario: A plain handler from a package

- **WHEN** a middleware file has `defineMiddleware("*", securityHeaders)` with a function from an npm
  package
- **THEN** it compiles and runs as handler middleware does today
