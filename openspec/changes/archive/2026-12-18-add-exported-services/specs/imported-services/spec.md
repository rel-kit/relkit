# imported-services Specification

## Purpose

Defines how an application mounts a service exported by a package with `importService`: how the service
is named, how its options are typed and checked, how its requirements, props, hooks, variables, access
rules and siblings are settled, what counts as a conflict, and how an import is upgraded and removed.

## ADDED Requirements

### Requirement: An export is mounted by one file

An application SHALL mount an exported service with `importService(exported, options)` as the named
export of `src/services/<folder>/service.ts`. The folder SHALL decide the service's name. `defineApp`
SHALL NOT change. `importService` SHALL be Labs and carry `@experimental`.

#### Scenario: A payments service is mounted

- **WHEN** `src/services/payments/service.ts` has `export const payments = importService(moyasar, { … })`
- **THEN** the application has a service `payments` with the public functions, events and errors of
  the export `moyasar`

#### Scenario: The export name differs from the folder

- **WHEN** the same file exports the constant under another name than its folder
- **THEN** `relkit check` reports `RELKIT_EXPORT_NAME`, as for any service

#### Scenario: Routing is not an import option

- **WHEN** `importService` is given `basePath`, `mount` or `middleware`
- **THEN** type-checking reports the option, because files in `src/routes` mount routes and middleware

### Requirement: The application sees the folder's names

Every member of an imported service SHALL be named `<folder>.<word>` wherever the application can
observe it: dependency names, handler contexts, the client, error codes and event names on the wire,
stored job, task, cache and bucket identities, spans and logs. The package's own code SHALL keep
working with the names it was written with.

#### Scenario: An application function calls an imported one

- **WHEN** a function declares `dependencies: { functions: ["payments.createPayment"] }`
- **THEN** `context.functions.payments.createPayment` is typed from the package's function

#### Scenario: The package raises its own error

- **WHEN** package code calls `context.fail("moyasar.declined", data)` inside the import `payments`
- **THEN** the caller receives the declared error `payments.declined` with that data

#### Scenario: The package reads its own cache

- **WHEN** package code calls `context.cache.moyasar.idempotency.get(…)` inside the import `payments`
- **THEN** the read uses the application's cache `payments.idempotency`

### Requirement: One export can be imported more than once

An application SHALL be able to import the same export into several folders. Each import SHALL have its
own members, identities, tables, props, hooks and bindings, and SHALL share none with another.

#### Scenario: Two regions

- **WHEN** `payments` and `payments-eu` both import the export `moyasar` with different props
- **THEN** `payments.createPayment` and `paymentsEu.createPayment` each read their own props and write
  their own tables

### Requirement: Options are typed from the contract and the application

The options of `importService` SHALL be typed from the export's contract and the application's own
entries. For each required kind, a key SHALL be optional when exactly one entry can serve it or one is
named `default`, SHALL be required with the union of fitting names when several can, and SHALL accept
no value when none can, with a type that states what to add. A database service on a driver the export
does not support SHALL NOT be offered.

#### Scenario: Three caches

- **WHEN** the export needs a cache and the application has `requests`, `timeline` and `live`
- **THEN** omitting `cache` is a type error and its type is the union of the three names

#### Scenario: No storage

- **WHEN** the export needs storage and the application has no `storage` entry
- **THEN** every value of `storage` is a type error whose message names the package and the entry to
  add in `relkit.config.ts`

#### Scenario: An unsupported driver

- **WHEN** the export supports `postgres` and `sqlite` and the only database service runs on MongoDB
- **THEN** naming that service is a type error whose message names the supported drivers

#### Scenario: One entry

- **WHEN** the export needs jobs and the application has one jobs entry
- **THEN** the `jobs` key may be omitted and that entry is used

#### Scenario: Two labelled caches

- **WHEN** the export's caches carry the labels `idempotency` and `rates`
- **THEN** `cache` takes one name for both or `{ idempotency, rates }`, each typed as the
  application's cache names

### Requirement: Requirements are enforced by the check and at startup

`relkit check` and startup SHALL enforce what the option types enforce, so an application that skips
type-checking cannot start with an unmet requirement.

#### Scenario: A capability is missing

- **WHEN** an import needs a cache and the application has none
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_REQUIREMENT`, naming the import, the
  package and the kind

#### Scenario: Several entries and no choice

- **WHEN** two entries can serve an import, none is `default` and the import names none
- **THEN** `relkit check` fails with `RELKIT_CONNECTION_REQUIRED` and lists both names

#### Scenario: A started build

- **WHEN** a built application starts with an import whose database service runs on an unsupported
  driver
- **THEN** startup fails with `RELKIT_SERVICE_IMPORT_REQUIREMENT` before it serves a request

### Requirement: Props are supplied by the importer and validated

`importService` SHALL take `props`, typed from the export's schema: a property without a default is
required. The values SHALL be validated against the schema by `relkit check` and at startup.

#### Scenario: A required prop is missing

- **WHEN** the export requires `callbackUrl` and the import gives none
- **THEN** type-checking reports the missing property and `relkit check` fails with
  `RELKIT_SERVICE_IMPORT_PROPS_INVALID`

#### Scenario: A value of the wrong shape

- **WHEN** `callbackUrl` is not a URL
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_PROPS_INVALID` and names the property

### Requirement: Hooks are implemented by the application

`importService` SHALL take `hooks`, one entry per hook of the export, each
`{ dependencies, handler(input, relkit) }`. A hook without a default SHALL be required. An
implementation SHALL run with the application's clients for the dependencies it declares, its input and
output SHALL be validated against the hook's schemas, and it SHALL replace the export's default.

#### Scenario: A hook reads the application's data

- **WHEN** `getCustomer` declares `dependencies: { databases: ["database"] }` and reads a customer
- **THEN** the package's call to the hook returns that customer's email and name

#### Scenario: A required hook is missing

- **WHEN** the export requires `getCustomer` and the import has no such entry
- **THEN** type-checking reports the missing property and `relkit check` fails with
  `RELKIT_SERVICE_IMPORT_HOOK_MISSING`

#### Scenario: An optional hook is left out

- **WHEN** the import gives no `describePayment` and the export declares a default for it
- **THEN** the package's call returns the default's result

#### Scenario: An implementation returns the wrong shape

- **WHEN** a hook's handler returns a value its output schema rejects
- **THEN** the package's call fails with a validation error that names the hook

#### Scenario: A hook is traced

- **WHEN** a package function calls a hook
- **THEN** the trace shows the hook as a child of that function's span, named with the folder's name

### Requirement: An implementation can call the hook's default

When a hook has a default, the handler of its implementation SHALL receive `next` as its third
argument, which runs the default and returns its validated output. A hook without a default SHALL have
no `next`.

#### Scenario: An implementation hands some cases back to the default

- **WHEN** `renderReceipt` has a default and the import's handler returns `next(input)` unless
  `input.locale` is `"ar"`
- **THEN** a call with `"en"` returns the default's output and a call with `"ar"` returns the
  handler's own

#### Scenario: A hook without a default

- **WHEN** the handler of a hook without a default reads its third argument
- **THEN** type-checking reports that there is no `next`

### Requirement: Variables of an import join the application's environment

The variables an export needs SHALL be validated at startup with the kind the contract records and
SHALL be listed by the environment commands. Inside the import, `context.env` SHALL hold only the
import's variables. `env` in `importService` SHALL be able to read a variable from another name.

#### Scenario: A secret is missing

- **WHEN** `MOYASAR_SECRET_KEY` is not set at startup
- **THEN** startup fails with the existing missing-variable error, naming the variable and the import

#### Scenario: A variable is renamed

- **WHEN** the import has `env: { MOYASAR_SECRET_KEY: envVar.secret("MOYASAR_LIVE_KEY") }`
- **THEN** the package's read of `context.env.MOYASAR_SECRET_KEY` returns the value of
  `MOYASAR_LIVE_KEY`

#### Scenario: The application's variables stay out

- **WHEN** package code reads a variable of the application that the export does not declare
- **THEN** the value is `undefined`

### Requirement: Access rules of imported functions come from the importer

`importService` SHALL take `access`, a map from a public function of the export to an access rule typed
by the application's roles and permissions. The rule SHALL be enforced for every caller, as for a
function of the application.

#### Scenario: A refund needs a role

- **WHEN** the import has `access: { refund: { roles: ["admin"] } }` and a user without that role calls
  `payments.refund`
- **THEN** the call is denied over HTTP, from a tool and from the runtime handle alike

#### Scenario: A role the application does not have

- **WHEN** `access` names a role the application's access control does not declare
- **THEN** type-checking reports one error on that entry

### Requirement: Sibling services are bound by folder

When an export requires another export of its package, `importService` SHALL take
`services: { <export>: <folder> }`, typed as the folders that import that export: optional with one
such folder and required with several.

#### Scenario: One import of the sibling

- **WHEN** `billing` imports `subscriptions` and `payments` is the only import of `moyasar`
- **THEN** `services` may be omitted and `subscriptions` calls `payments.createPayment`

#### Scenario: The sibling is not imported

- **WHEN** `billing` imports `subscriptions` and no folder imports `moyasar`
- **THEN** type-checking reports an error and `relkit check` fails with
  `RELKIT_SERVICE_IMPORT_SIBLING_MISSING`

#### Scenario: Two imports of the sibling

- **WHEN** `payments` and `payments-eu` both import `moyasar`
- **THEN** `services.moyasar` is required and accepts only those two folder names

### Requirement: Conflicts fail and nothing is overridden

When a member name, a table name or an environment variable of an import
equals one the application or another import already has, `relkit check` and startup SHALL fail with
`RELKIT_SERVICE_IMPORT_CONFLICT`, naming both sources and a fix. Neither side SHALL be replaced.

#### Scenario: An application file in the import's folder

- **WHEN** the application adds `functions/refund.function.ts` in the folder of an import that has
  `refund`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_CONFLICT` and suggests renaming the file

#### Scenario: Two imports need one variable

- **WHEN** two imports both read `MOYASAR_SECRET_KEY`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_CONFLICT` and suggests `env` on one of them

### Requirement: The installed contract and runtime are compatible

`relkit check` SHALL fail when an imported package's contract has a format version the installed RelKit
does not know, and when the application resolves more than one copy of `relkit`.

#### Scenario: A newer contract

- **WHEN** a package was built with a contract format the application's RelKit does not know
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_CONTRACT_VERSION`, naming both versions

#### Scenario: Two copies of RelKit

- **WHEN** a package installs its own copy of `relkit`
- **THEN** `relkit check` fails with `RELKIT_SERVICE_IMPORT_RUNTIME_COPY` and names the package

### Requirement: An upgraded package is checked again

After the installed version of an imported package changes, `relkit check` SHALL NOT reuse a cached
result, and a new required prop, hook, variable, capability or sibling SHALL be reported by the same
type errors and codes as on first import.

#### Scenario: A new required hook

- **WHEN** an upgrade adds a required hook and the import does not implement it
- **THEN** type-checking and `relkit check` report it as a missing hook

### Requirement: An imported service is tested with the application's helpers

`createTestApplication` SHALL accept `props` and `hooks` keyed by the import's folder name, replacing
those of `importService` for the test.

#### Scenario: A hook is replaced in a test

- **WHEN** a test gives `hooks: { payments: { getCustomer: fake } }`
- **THEN** the import's functions call `fake` and the application's implementation is not run
