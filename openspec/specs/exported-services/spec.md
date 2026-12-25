# exported-services Specification

## Purpose

Defines how a RelKit service is prepared for use in other applications: what its author declares with
`exportService`, what RelKit infers, the rules the service must meet, how it runs on its own, and the
library build and contract that an importing application reads.

## Requirements

### Requirement: An exported service is declared beside its service

A service SHALL be exported by the file `export.ts` in its folder, whose default export SHALL be
`exportService(service, options)` and which SHALL have no other export. `defineService` and the service's layout SHALL
stay as in an application. A package MAY export several services, each from its own folder, and its
entry module SHALL re-export each under its service's name. `exportService` SHALL be Labs and carry `@experimental`.

#### Scenario: A service gains an export

- **WHEN** `src/services/moyasar/export.ts` has `export default exportService(service, { … })` and no
  other file of the service changes
- **THEN** `relkit check` passes, reports no `RELKIT_EXPORT_DEFAULT`, and the service runs in its own
  project as before

#### Scenario: A named export

- **WHEN** `export.ts` has `export const moyasar = exportService(service, { … })` and no default export
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_FILE` and names `export default`

#### Scenario: Two exports in one package

- **WHEN** a package has `export.ts` in `moyasar` and in `subscriptions`
- **THEN** its build lists both and an application can import either

### Requirement: Requirements are inferred from the service

RelKit SHALL derive what an exported service needs from its own descriptors: a cache, storage, a
database, realtime, jobs, durable events, email and a model, from the caches, buckets, entities or
`databases` dependencies, channels, jobs and tasks, durable event functions, emails and agents it has.
The author SHALL NOT declare them.

#### Scenario: A cache file is added

- **WHEN** an exported service gains `cache/idempotency.cache.ts`
- **THEN** the next build lists `cache` under the service's requirements with no change to `export.ts`

#### Scenario: Nothing is needed

- **WHEN** an exported service has only functions and events
- **THEN** its contract lists no store or provider requirement

### Requirement: Database drivers follow the entities and can be narrowed

The drivers an exported service supports SHALL be those that can serve every feature its entities use.
`database.drivers` in `exportService` SHALL be able to remove drivers from that set and SHALL NOT add
one. An exported service SHALL use one database service.

#### Scenario: A vector index

- **WHEN** an entity of the service declares a vector index
- **THEN** the contract lists only the drivers that support it

#### Scenario: A driver is added by hand

- **WHEN** `database.drivers` lists a driver the entities' features rule out
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED` and names the feature

### Requirement: Props are plain values declared by a schema

`exportService` SHALL accept `props`, a schema of JSON-serialisable values the importing application
supplies. Every function, task, job, middleware and event function of the service SHALL read them as
`context.props`, typed from the schema, with defaults applied. A property without a default SHALL be
required of the importer.

#### Scenario: A prop with a default

- **WHEN** `props` declares `currency` with the default `"SAR"` and the importer gives none
- **THEN** `context.props.currency` is `"SAR"`

#### Scenario: A service without props

- **WHEN** `exportService` declares no `props`
- **THEN** `context.props` is an empty object and the importer has no `props` key to fill

### Requirement: Hooks are declared and listed as dependencies

`exportService` SHALL accept `hooks`, each declared with `exportService.hook` and an `input` schema, an
`output` schema, a description and an optional `default`. A descriptor of the service SHALL list a hook
under `dependencies.hooks` by name and call it as `context.hooks.<service>.<name>`. A hook without a
`default` SHALL be required of the importer.

#### Scenario: A hook is called

- **WHEN** a function lists `"moyasar.getCustomer"` under `dependencies.hooks`
- **THEN** `context.hooks.moyasar.getCustomer` takes the hook's input type and returns its output type

#### Scenario: A hook that is not declared

- **WHEN** a function lists a hook that `exportService` does not declare
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_HOOK_UNDECLARED` and names the function

#### Scenario: A hook nobody lists

- **WHEN** `exportService` declares a hook that no descriptor lists
- **THEN** `relkit check` warns with `RELKIT_SERVICE_EXPORT_HOOK_UNUSED`

### Requirement: Environment variables are inferred from named reads

The variables an exported service needs SHALL be those its files read by name from `context.env` or a
middleware's `relkit.env`, each with the kind the package's own environment contract gives it. A read that
cannot be resolved to a name SHALL fail the check.

#### Scenario: A named read

- **WHEN** a function reads `context.env.MOYASAR_SECRET_KEY` and the package's `defineEnv` declares it
  as a secret
- **THEN** the contract lists `MOYASAR_SECRET_KEY` as a secret

#### Scenario: A computed read

- **WHEN** a file of the service reads `context.env[name]` or passes `context.env` to another function
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_ENV_DYNAMIC` at that line

#### Scenario: The process environment

- **WHEN** a file of the service reads `process.env.MOYASAR_SECRET_KEY`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_PROCESS_ENV` and names `context.env`

#### Scenario: A variable the package does not declare

- **WHEN** a function reads `context.env.MOYASAR_REGION` and the package's `defineEnv` has no such key
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_ENV_UNDEFINED`

### Requirement: An exported service carries nothing of its host project

An exported service SHALL depend only on its own descriptors and on exported services of the same
package, SHALL import only files of its own folder and plain helper modules under `src/lib/`, SHALL
use `connection` only as a logical label that the importer maps, and SHALL run no raw SQL.

#### Scenario: A dependency on a service that is not exported

- **WHEN** a function of an exported service lists `"reports.daily"` and `reports` has no `export.ts`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_CROSS_SERVICE`

#### Scenario: An import from the host

- **WHEN** a file of an exported service imports from `src/platform` or from another service's folder
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT` and names the file

#### Scenario: Two caches with labels

- **WHEN** two caches of an exported service declare `connection: "idempotency"` and
  `connection: "rates"`
- **THEN** the contract lists the cache labels `idempotency` and `rates`, and the service runs in its
  own project on the development entries of those names, else by the existing rule

#### Scenario: Raw SQL

- **WHEN** a function of an exported service runs a raw SQL statement
- **THEN** `relkit check` fails with `RELKIT_SERVICE_EXPORT_RAW_SQL`

### Requirement: Sibling services may depend on each other

An exported service SHALL be able to depend, by name, on the public members of another exported service
of the same package, and the contract SHALL record that service as required. Each exported service
SHALL own its entities and SHALL reach a sibling's data only through the sibling's public functions.

#### Scenario: A sibling's function

- **WHEN** a `subscriptions` function lists `"moyasar.createPayment"` and both services are exported
- **THEN** `relkit check` passes and the contract of `subscriptions` requires the service `moyasar`

#### Scenario: A sibling's entity

- **WHEN** a `subscriptions` function reads an entity that the `moyasar` service owns
- **THEN** `relkit check` fails and names the sibling's public functions as the way to reach it

### Requirement: Entities and middleware live in the service's folder

The entities of an exported service SHALL be the entity files under its `entities/` folder, registered
in the package's development database service, and its middleware SHALL be the files under its
`middleware/` folder. An exported service SHALL hold no route files; route files that name its
functions serve it.

#### Scenario: A webhook in the package's own project

- **WHEN** the package has `src/routes/moyasar/webhook/route.ts` with `POST: "moyasar.handleWebhook"`
- **THEN** the package's own server answers `POST /moyasar/webhook`

#### Scenario: An entity is registered in development

- **WHEN** the development database service registers `{ payments: Payment }` from the service's
  `entities/` folder
- **THEN** the service's functions use `context.database.payments` and the contract lists the entity

### Requirement: The package's own mount files are suggestions

A route file under `src/routes/<service>/` and a middleware file of the package that name only members
of one exported service and its siblings SHALL be recorded in the contract as suggested mounts: kind,
path (for routes, relative to `/<service>`), method, target name and the route's serialisable options.
Other route and middleware files SHALL be left out. `exportService` SHALL take no option for them.

#### Scenario: A suggested middleware

- **WHEN** the package has `src/routes/middleware/track.middleware.ts` with
  `defineMiddleware("*", "posthog.track")`
- **THEN** the contract suggests the middleware `track` at `*`

#### Scenario: A raw route

- **WHEN** a route file under `src/routes/moyasar/` has `POST: { handler }`
- **THEN** the contract leaves it out and the build output says why

#### Scenario: A file of the development host

- **WHEN** a route file names a function the package does not export
- **THEN** the contract leaves it out

### Requirement: Development values let the service run on its own

`exportService` SHALL accept `dev`, holding values for `props` and implementations for hooks. They
SHALL be used only when the service runs in its own project and in its tests that give no replacement,
and SHALL NOT be part of the contract or reach an importer.

#### Scenario: A required hook in development

- **WHEN** the package runs `relkit dev` and a function calls a required hook that has a `dev`
  implementation
- **THEN** the call returns what that implementation returns

#### Scenario: A required value without a development value

- **WHEN** a required prop or hook has no `dev` value
- **THEN** `relkit check` warns with `RELKIT_SERVICE_EXPORT_DEV_VALUE`, and using the missing value in
  the package's own server fails with the same code

### Requirement: The build of a package is a library with a contract

In a project with at least one exported service `relkit build` SHALL write the compiled services with
their declarations and their embedded contract to `dist/`, and a snapshot of it beside the generated
graph. The contract lists, per export, its public members, requirements,
database drivers, environment variables, props, hooks, entities, middleware, suggested mounts and sibling
services. The build
SHALL print that list and SHALL write the same bytes for the same sources.

#### Scenario: A package is built

- **WHEN** `relkit build` runs in a package with the exported service `moyasar`
- **THEN** `dist/` holds the service and its contract, and the output lists the service's public
  members, requirements, variables, props, hooks, entities, middleware and suggested mounts

#### Scenario: The snapshot

- **WHEN** `relkit build` finishes in a package
- **THEN** `.relkit/generated/contract.json` holds the same contract as `dist/`

#### Scenario: The contract is in the types

- **WHEN** an editor in an importing application hovers `RequirementsOf<typeof moyasar>`
- **THEN** it shows the same requirements, props and hooks as the contract file

#### Scenario: Nothing of the host is shipped

- **WHEN** the contract is read
- **THEN** it holds no value of a variable, no `dev` value and nothing of the package's
  `relkit.config.ts`

### Requirement: A package depends on RelKit as a peer

The build of a package SHALL fail when `relkit` is not listed as a peer dependency, and the contract
SHALL record the RelKit version that built it and a format version.

#### Scenario: RelKit is a direct dependency

- **WHEN** a package lists `relkit` under `dependencies` and runs `relkit build`
- **THEN** the build fails with `RELKIT_SERVICE_EXPORT_PEER` and names `peerDependencies`

### Requirement: An exported service is tested with the existing test helpers

`invokeFunction` SHALL accept `props`, and hook replacements through its `clients` option;
`createTestApplication` SHALL accept `props` and `hooks` keyed by service name. Without a replacement
the `dev` values SHALL apply.

#### Scenario: A function is invoked with a fake hook

- **WHEN** a test calls `invokeFunction` with `props` and a replacement for `getCustomer`
- **THEN** the handler reads those props and its call to the hook returns the replacement's value

#### Scenario: A webhook is tested over HTTP

- **WHEN** a test creates a test application from the package's configuration and posts to the
  package's webhook route
- **THEN** the route answers as it does in `relkit dev`

### Requirement: An exported service holds no notification

`relkit check` in a package SHALL fail with `RELKIT_SERVICE_EXPORT_NOTIFICATION` when an exported service
defines or sends a notification, or is itself a notifications service, and SHALL name an event or a hook as the
way to let the importer notify.

#### Scenario: A package with a notification

- **WHEN** an exported service has `notifications/paid.notification.ts`
- **THEN** the check fails with that code at that file

### Requirement: An imported member keeps its types

The generated registry SHALL type each member of a mounted service from its export: a function's input and
output, and every other kind as its descriptor. A package built before this change SHALL still type-check.

#### Scenario: A wrong input

- **WHEN** a function calls `context.functions.payments.createPayment` of an import with a field it does not have
- **THEN** type-checking reports an error on that field
