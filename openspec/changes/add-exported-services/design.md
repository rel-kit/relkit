# Design

## Context

See `proposal.md` for the motivation. This design starts from the owner's plan ("Import And Export
Plan", 2026-12-15) and from a reading of the working tree at 1.3.1. The plan's decisions stand unless a
decision below says otherwise; where the code disagrees with the plan, the decision names the file.

What exists today and shapes the approach:

- **Discovery** globs `src/**/*.ts`, keeps files that call a known `define*` factory
  (`compiler/discovery/ast-prefilter-scan.ts`) and imports each in a child process. It never scans a
  package. A file belongs to a service by its path (`contracts/application-layout-paths.ts`).
- **Identity** is bound once per descriptor object in a `WeakMap`; a second binding throws
  (`invocation/identity-bind.ts`). The compiler names a descriptor `<service>.<word>` from the folder
  (`compiler/normalize-name-form.ts`) and the generated manifest binds it at run time.
- **The registry** (`.relkit/generated/context-registry.d.ts`) lists names by kind. Provider entries
  are known at the type level only (`ApplicationConnectionsOf<typeof app>`), and no database driver is
  listed.
- **Selection** of a store or provider entry already follows one rule: the entry `connection` names,
  else `default`, else the only one, else `RELKIT_CONNECTION_REQUIRED`.
- **Environment** is declared with `defineEnv`; the compiler does not read `context.env.X`.
- **Entities** are registered by hand in `defineDatabase({ entities: { users: User } })`; the map key
  is the accessor (`context.database.users`). There is no table prefix and no rule about which
  service may write a table.
- **Routes** are found only under `src/routes/**/route.ts`; `ALL` is reserved for the Better Auth
  mount; core rejects a service descriptor with its own `handler`.
- **`relkit build`** writes `.relkit/build` for a server. There is no library build.
- **Better Auth** is named in about twenty places of the compiler and build, and its entities are
  generated from each application's auth config (`relkit auth generate`).
- **Codes** `RELKIT_EXPORT_DEFAULT` and `RELKIT_EXPORT_NAME` already exist and mean how a file exports
  its definition. `invokeFunction` already has an option `hooks` (invocation hooks).

## Goals / Non-Goals

**Goals:**

- A service keeps its code when it moves into a package; its functions, events and tests do not change.
- One file mounts an export, and every unmet requirement is a type error an application developer can
  read, repeated by `relkit check` and by startup.
- An import cannot overwrite or write into what the application owns, and the application cannot write
  an import's tables.

**Non-Goals:**

- A sandbox. An imported package is trusted code running in the application's process; it can read
  `process.env` and open sockets. The rules here are guardrails for honest packages and are enforced
  in the author's check, not against a hostile one.
- Changes to `defineApp`, changes to `defineService` other than its `middleware` list (D16), new
  `package.json` fields, a separate testing API.
- Long-lived per-application client objects, references from a package to application tables, and
  overridable constants (plan, non-goals and D7).
- Data migrations shipped by a package (open question 8).
- The automatic breaking-change report (plan section 9, a later phase).
- Any change to Better Auth (D24).

## Decisions

### D1. A package is a normal project; `export.ts` has a default export

A package is a RelKit project with a `relkit.config.ts` used for development only. Each exported
service has `src/services/<name>/export.ts` with `export default exportService(service, …)`, as the
plan writes it, and `src/index.ts` re-exports each under its name
(`export { default as moyasar } from "./services/moyasar/export.js"`). `RELKIT_EXPORT_DEFAULT` does
not apply to `export.ts`. An `export.ts` without a default export, or with any other export, fails
with `RELKIT_SERVICE_EXPORT_FILE`. `exportService` and `importService` are
exports of `relkit/services`.

### D2. New codes use `RELKIT_SERVICE_EXPORT_*` and `RELKIT_SERVICE_IMPORT_*`

`RELKIT_EXPORT_*` is taken (see Context). An import with two candidate entries and no choice reports
the existing `RELKIT_CONNECTION_REQUIRED`, not a new code. `RELKIT_MISSING_TARGET` and
`RELKIT_DB_MIGRATION_PENDING` are reused as the plan says.

### D3. The contract is data in the package and a type on the export

Inferred requirements are not in the TypeScript type of `exportService(…)`, because the compiler finds
them. The library build therefore writes two things:

- The contract data, embedded in the built `export.ts` in `dist/` so an importer reads it with the
  package. The same data is written to `.relkit/generated/contract.json`, beside the graph and
  manifest every project gets, as the author's snapshot. Per export it holds its members by kind and exposure, requirements by kind,
  database drivers, environment variables with their kind, the JSON Schema of `props`, hooks with
  their schemas and whether each is required, entities, middleware, suggested mounts (D16), sibling services, the package name and
  version, the RelKit version that built it, and `formatVersion`.
- The emitted declaration of each `export.ts`, rewritten so the export has the type
  `ExportedService<Contract>`, where `Contract` is a literal type with the same facts.

`importService<C>(exported: ExportedService<C>, options: ImportOptions<C>)` computes the option type
from `C` and the application's registry. No file is generated per import in the application.
_Alternative:_ generate one option type per import into `.relkit/generated`. Rejected: the types would
not exist before the first check, and a hand-written import would be untyped until then.

### D4. Requirements are inferred from the graph of the exported service

The plan's inference table (5.5) is kept: caches, buckets, entities or `databases`, entity features
that narrow drivers, channels, jobs and tasks, durable events, emails, agents, environment reads,
hooks and middleware. `database.drivers` in `exportService` may narrow the inferred set and never widen it
(`RELKIT_SERVICE_EXPORT_DRIVER_WIDENED`). An exported service uses one database service.

### D5. Environment variables are inferred from static reads

A new source pass over the files of an exported service collects `context.env.X`, `relkit.env.X` and
destructuring of either. The kind of each variable (secret, string, URL and so on) comes from the
package's own `defineEnv`. These fail the package's check: a computed read
(`RELKIT_SERVICE_EXPORT_ENV_DYNAMIC`), `env` passed whole to another function (the same code),
`process.env` in the service (`RELKIT_SERVICE_EXPORT_PROCESS_ENV`), and a read the package's
`defineEnv` lacks (`RELKIT_SERVICE_EXPORT_ENV_UNDEFINED`). Helpers take the values they need as
arguments. _Alternative:_ declare the variables in `exportService`. Rejected by the plan's principle
"infer, don't declare"; the spike in phase 0 confirms the pass is cheap enough to keep.

### D6. `props` are plain values; development values live beside them

`props` is a Standard Schema of JSON-serialisable values, read as `context.props` in functions, tasks,
jobs, middleware and event functions of the service. A property without a default is required.

The plan has no way to run a package on its own when a prop or hook is required. `exportService` takes
`dev: { props, hooks }`, used only when the service runs in its own project (`relkit dev`, and tests
that give no replacement). `dev` is not part of the contract and an importer never receives it. A
required prop or hook without a development value is reported as
`RELKIT_SERVICE_EXPORT_DEV_VALUE` (a warning in the check, an error when the missing value is used).

### D7. Hooks are a dependency kind, implemented inline by the importer

`exportService.hook({ description, input, output, default? })` declares a hook. A function lists it as
`dependencies: { hooks: ["moyasar.getCustomer"] }` and calls `context.hooks.moyasar.getCustomer(input)`.
A hook without `default` is required.

The application implements it inside `importService` as `{ dependencies, handler(input, relkit) }`
(the owner's choice on 2026-12-15, over a function name). The compiler lowers each implementation to a
graph node of kind `hook` named `<folder>.<hook>`, with edges for its `dependencies`. The engine runs
it as a nested invocation of the calling function: its own span, the application's clients for the
declared dependencies, input and output validated against the contract, the caller's session and
transaction rules as for a nested function call. A `default` is a pure function of the input and runs
without a context.

`hooks` is already a word in `defineEntity` and in `invokeFunction`. The dependency kind keeps the name
because the plan uses it throughout; tests replace hooks through the existing `clients` option (D21).

`next`: when a hook has a `default`, the implementation's handler receives a third argument, `next`,
that runs the default with an input of the hook's input schema and returns its validated output. It
lets an application handle some cases and hand the rest back to the package, without copying the
default (owner's choice, 2026-12-17; answers open question 3). A hook without a default has no `next`,
and its type says so. `next` runs inside the same nested invocation and adds no span of its own.

### D8. `importService` makes its own descriptor objects

`importService(exported, options)` returns a service descriptor that holds an instance of every member
of the export: a new object with the same options and handler and a new unbound identity. The compiler
names each instance `<folder>.<word>`, and the manifest binds it through the application's
`service.ts`. The export's own objects are never bound in the application, so one export can be
imported under any folder name and more than once. _Alternative:_ bind the package's objects directly
and allow one import per export. Rejected: the plan allows several (`payments`, `payments-eu`).

An instance is made by running the member's own define factory again, never by copying the object
(spike 0.1). Each factory keeps the options it was given on the descriptor under an internal,
non-enumerable symbol, and `importService` calls the factory with those options, with every name they
store rewritten through the import's name map (D9): dependency lists, `errors` by name, a job's
`task`, an agent's `tools`, a tool's `target`. A copied object would keep closures over the original
(a task's and a job's `trigger`, an error's class, which raises its own bound identity) and would miss
what a factory does not keep as a field (an agent's runtime adapter; a bucket's `connection`, kept as
`profile`). Every copy gets a fresh `id` and `ref`, since both hold the original's unbound ID.

### D9. Folder names outside, the package's names inside

The published code refers to its own members by the export's name. At run time every member of an
import gets a context built through a name map held by the import: `moyasar.idempotency` →
`payments.idempotency`, the hook and error names likewise, `database` → the bound database service,
and a sibling's name → the folder that imports it. `context.fail("moyasar.declined")` raises
`payments.declined`.

Everything observable from outside uses the folder's name: graph IDs, dependency names in application
code, the wire names of errors and events, cache key and bucket prefixes, job and task identities,
spans and logs. When the folder has the export's name the map is the identity.

Renaming an import's folder therefore changes stored identities and table names. The existing
`RELKIT_IDENTITY_MOVED` report covers the identities; D15 covers the tables.

The map is applied in two places, both when the instance is made (spike 0.2): the names the options
store are rewritten (D8), so the engine resolves `payments.idempotency` with no change, and the
instance's handler is wrapped so the context it receives shows each client map under the package's
service name (`context.cache.moyasar` reads `context.cache.payments`) and `context.fail` maps the
error name. The engine's context building is not changed for this.

### D10. The option type per kind

For each required kind the application has zero, one or several entries that can serve it:

| Entries that fit | The key                                                      |
| ---------------- | ------------------------------------------------------------ |
| none             | required, and its type is a message string, so no value fits |
| one              | optional; chosen automatically                               |
| several          | required; the union of their names, unless one is `default`  |

A database service on a driver the export does not support is left out of the union; when none is
left the type is the message. Required props and hooks are required properties. Each key carries the
contract's description as TSDoc, and `RequirementsOf<typeof exported>` shows the whole contract in one
hover. The messages are literal string types, checked in the type tests on TypeScript 5.9 and 7.

The library build writes each message into the contract type (`messages: { cache: "…" }`), and the
option type reads it; the type never builds a message from a union (spike 0.4). A template over the
drivers `"postgres" | "sqlite"` gives one message per driver. The two compilers report the same message
text with different codes (5.9: `TS2345` with the missing property as a second line; 7: `TS2741`),
different union and property order, and 5.9 shortens long types with `{ ...; }`, so type tests assert
the message text, never a whole diagnostic.

The registry gains two things for this: the driver of each database service, and the map of import
folder to export (for D18).

### D11. Selection: the import's choice, then the existing rule

A cache, bucket, channel, job, email or agent of an imported service uses the entry the import names
for its kind; without one, the existing rule applies unchanged (`default`, else the only entry, else
`RELKIT_CONNECTION_REQUIRED`). The plan's D10 dropped the `default` step and presented the rule as new.
In an exported service `connection` is a logical label, never an application entry (plan 5.5). A
service that needs two entries of one kind labels its descriptors (`connection: "idempotency"`,
`connection: "rates"`); the contract lists the labels per kind, and the import maps them as
`cache: { idempotency: "requests", rates: "timeline" }`, or one name for all. Each label is typed as
its own key by the rule of D10. In the package's own project a label selects the development entry of
the same name, else the existing rule.

### D12. Environment in the application

The variables of an import are added to the application's environment contract with the kind the
contract records, so startup validates them and `relkit env` lists them. The application's own
`context.env` type does not gain them. Inside the import `context.env` holds only the import's
variables under the names the package reads. `env: { X: envVar.secret("Y") }` reads `X` from `Y`.
Two imports, or an import and the application, that need one variable name are a conflict (D17).

### D13. Entities join the bound database service under a prefix

Entity files of an exported service live in its `entities/` folder. In the package they are registered
in the development database service by hand, as today; the boundary policy already lets a database
service import `entities/*.entity.ts` of another service. The registered key is the accessor the
package's code uses (`context.database.payments`).

In the application nothing is registered by hand. The import adds an instance of each entity to the
bound database service, with the folder as prefix on all three names:

|             | In the package | In the application (folder `payments`) |
| ----------- | -------------- | -------------------------------------- |
| Entity name | `Payment`      | `PaymentsPayment`                      |
| Table       | `payment`      | `payments_payment`                     |
| Accessor    | `payments`     | `paymentsPayments`                     |

Relations between the export's own entities keep working; an entity cannot relate to an application
entity. Inside the import `context.database` has only its own entities under the package's keys.
The entity name is prefixed as well as the table because two entities named `Payment` cannot share one
database service. The prefix goes on the package's own table name, whatever it is: the default table of
`Payment` is `payments`, so its imported table is `payments_payments`. Index and constraint names follow
the prefixed table, so two imports do not collide (spike 0.3). An instance is the entity defined again
with each relation thunk returning the instance of its target.

### D14. The application reads, only the import writes

The application's repository for an imported entity has the read methods only; a write is a type error
and, at run time, `RELKIT_SERVICE_IMPORT_WRITE_DENIED`. The members of an import are the only writers
of its tables, and an import's members can reach no other table. A hook runs as application code, so
it reads the import's tables and cannot write them (plan D13).

Raw SQL is outside this rule: the database cannot tell which table a statement writes. Raw SQL in an
exported service is an error (`RELKIT_SERVICE_EXPORT_RAW_SQL`), because its table names change with
the folder; raw SQL in the application stays the application's responsibility (open question 7).

### D15. Migrations stay the application's

Because imported entities are in the database service's metadata, the existing `relkit db migrate
create` diff includes them. `relkit add service --from` runs that command after writing `service.ts`;
there is no second generator. After a package upgrade the existing `RELKIT_DB_MIGRATION_PENDING` is
reported, naming each import whose entities changed and its installed version.

`--adopt-tables` covers a service that was internal before: when the recorded schema has tables with
the unprefixed names, the migration renames them instead of creating new ones. Renaming an import's
folder is handled the same way.

On MongoDB imported entities follow the application's own (spike 0.6): `relkit db migrate create`
writes a blank file, with the search index of each new vector index as today, and `relkit db migrate
up` creates the declared indexes of every registered entity before the migrations run, imported ones
included under their prefixed collection names. There is no snapshot file and no second generator.

### D16. Middleware and routes are mounted by name from application files

Routes already mount a function by name from `src/routes`. Middleware gets the same split, and an import
serves nothing over HTTP on its own. This replaces the plan's route base path, `mount: false` and the
service's `handler` (owner's choice, 2026-12-17).

- **A service can own middleware.** `defineMiddleware({ dependencies?, provides?, handler })`, without a
  path, in `src/services/<name>/middleware/<word>.middleware.ts`, is named `<service>.<word>` and is
  listed in `defineService({ middleware: [...] })`. Its dependencies reach its own service's members as
  a function's do. Every service may own middleware, exported or not; the form is Labs.
- **A middleware file mounts it by name.** `defineMiddleware(path, "<service>.<word>")` in
  `src/routes/middleware/` mounts it at `path`. The name is typed from the registry; an unknown one is
  the existing `RELKIT_MISSING_TARGET`. Path grammar, order and route relationships follow the existing
  rules, and `http.from` reads the data the named middleware provides. Middleware no file mounts never
  runs; the Inspector shows it as not mounted and the check says nothing, because leaving it off is a
  choice.
- **Routes stay in `src/routes`.** No service holds route files, exported or not. An import is served by
  application route files that name its functions (`POST: "payments.handleWebhook"`) with the existing
  function-route options. A webhook that needs the exact request bytes verifies them in owned
  middleware, which has the request.
- **Suggested mounts.** In the package's own project, a route file under `src/routes/<service>/` and a
  middleware file that name only members of one exported service and its siblings are mounts that
  service suggests. The library build records each in the contract as data: kind, path (for routes,
  relative to `/<service>`), method, target name and the route's serialisable options. A raw `handler`
  route and any file that names the development host are left out, and the build output says which.
  `exportService` takes no option for them, and nothing reads them at run time; only the CLI does
  (D23).

Mounted middleware of an import runs with the import's context: the package's names inside (D9), the
import's variables and `relkit.props`. A route file the application writes is an ordinary route: its
ID comes from its path, it is in OpenAPI and the Inspector, and the existing route collision check
covers it. Better Auth's `ALL` mount and core's rule that a service descriptor has no `handler` are not
changed.

_Alternative:_ import the middleware object from the package (`defineMiddleware("*", posthogMiddleware)`).
Rejected: the object belongs to no import, so its functions, variables and props are unbound, and it
breaks the rule that descriptors refer to each other by name. A plain handler function from any package
keeps working with `defineMiddleware(path, handler)`. _Alternative:_ `basePath`, `mount` and
`middleware` options on `importService`. Rejected: they hide where requests are handled inside the
binding instead of in `src/routes`.

### D17. Conflicts fail in the check and at startup

A member name the folder already has, a table name, or an environment
variable shared by two owners reports `RELKIT_SERVICE_IMPORT_CONFLICT` with both sources and the fix
the plan's table gives (6.6). Startup repeats the check on the built graph. Nothing is merged or
overwritten.

### D18. Several services per package, and siblings

A package may export several services. One may depend on another of the same package by name; any
other cross-service dependency is `RELKIT_SERVICE_EXPORT_CROSS_SERVICE`. The contract records the
sibling. The importer binds it with `services: { moyasar: "payments" }`, typed as the folders that
import that export: optional with one, required with several, and with none a type error and
`RELKIT_SERVICE_IMPORT_SIBLING_MISSING`. Plain helper modules shared by exported services live in
`src/lib/`; an import of any other file outside the service folder is
`RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT`.

### D19. Access rules for imported functions

A function's `access` rule names the application's roles and permissions, which a package cannot know.
`importService` takes `access: { <member>: rule }`, typed as the function's own `access` option is in
the application. The engine enforces it for every caller, as for any function. A package may declare
an `access` predicate over its own input; roles and permissions come from the importer.

### D20. The library build

`relkit build` in a project with at least one `export.ts` builds a library instead of a server: it runs
the check, compiles `src` to `dist/` with declarations, writes the contract (D3) and prints the summary
of the plan (5.7). It fails with `RELKIT_SERVICE_EXPORT_PEER` when `relkit` is not a peer dependency,
because a second copy of RelKit in an application breaks descriptor checks. The development host
(`relkit.config.ts`, the development database service, `dev` values) is not part of the contract.

In the application, a contract with a `formatVersion` the installed RelKit does not know, and a second
resolved copy of `relkit`, each fail the check with their own code
(`RELKIT_SERVICE_IMPORT_CONTRACT_VERSION`, `RELKIT_SERVICE_IMPORT_RUNTIME_COPY`).

### D21. Testing

`invokeFunction` gains `props`. Hook replacements go through its existing `clients` option, as every
other dependency client does. `createTestApplication` gains `props` and `hooks`, each keyed by service
name. In a package's own tests the `dev` values are the defaults.

### D22. Versioning is written guidance in this change

The guide "Export a service" lists the plan's table of contract changes that break importers
(section 9). The automatic report from contract snapshots is the plan's later phase and is not in this
change: no baseline file, no `--accept-contract`, no breaking-change code. `relkit service diff`
(D28) only shows the difference between two contracts: it classifies nothing as breaking and blocks
nothing.

### D23. CLI

- `create-relkit <directory> --export` creates a package project with one exported service.
- `relkit add service <name> --export` adds an exported service to a package project.
- `relkit add service <name> --from <package>` imports an export. `--export <service>` picks one when
  the package has several (the plan's spelling: with `--from` the flag names an export, without it
  the flag creates one), `--all`
  imports every export into default folders with siblings bound, `--update` adds stubs for new
  required props and hooks after an upgrade, `--adopt-tables` is D15. Headless runs choose with
  `--database`, `--cache`, `--storage`, `--jobs`, `--email`, `--model` and repeatable
  `--prop key=value`; a choice that is needed and not given fails before anything is written.
- Mounts are offered, never assumed. For each suggested middleware the import asks whether to enable
  `<folder>.<word>` and at which path, the suggested path being the default. For the suggested routes it
  asks once whether to mount them and under which prefix, default `/<folder>`. Each yes writes an
  ordinary file: `src/routes/middleware/<folder>-<word>.middleware.ts` with
  `defineMiddleware(path, "<folder>.<word>")`, and route files under `src/routes/<prefix>/` with the
  package's names rewritten to the folder's. Headless runs mount nothing unless told: repeatable
  `--middleware <word>[=<path>]`, `--routes [<prefix>]`, `--no-middleware`, `--no-routes`, and `--yes`
  for every suggestion at its default. An existing file, or a method and path already served, is never
  overwritten: the command asks for another path or prefix, or fails headless. The output lists what
  was skipped and the command that mounts it later.
- `relkit add middleware <service>.<word> [--path <path>]` writes the mount file later, for the
  middleware of any service.
- `--update` also offers the suggestions that are new in the contract.
- `relkit remove service <name>` removes an imported service's folder, its lines in `.env.example` and
  the mount files that name only that service.
  `--drop-tables` writes a migration that drops its tables; it is never applied implicitly.

Every command goes through the existing scaffold transaction and prints the plan's result lines.

### D24. Better Auth is not touched

The owner decided on 2026-12-15 that Better Auth stays as it is. No file of `packages/better-auth`
changes, and no Better Auth special case in the compiler, build or runtime is moved or removed.
`defineBetterAuthService`, its mount, `relkit auth generate` and the typed session keep their code.
The existing Better Auth tests are not edited and must pass. The plan's "retire the hard-coded special
case" and "rebuild Better Auth on this API" are a later change.

### D25. The check cache keys on imported packages

The whole-result cache of `fast-start-and-build` gains the name, version and contract hash of every
imported package in its key, so an upgrade is never served from the cache.

### D26. Inspector

A service node of an import carries its package, version, export name, requirements and the entry
bound to each, its hooks and whether each uses the default. The Inspector shows an "Imported" badge and
these fields on the service page and marks imported entities read-only.

### D27. Effect rules and the reviewer

Every task that edits code follows the `use-effect` skill and passes the traits check before its box
is ticked. Each phase that edits code ends with the `effect-reviewer` agent on the phase's diff, in a
session that did not write the code.

### D28. `relkit service diff` shows what a version changes, and blocks nothing

`relkit service diff <name> --to <version>` reads the contract of `<version>` from the project's
configured registry without installing it and compares it with the installed one. In an application
`<name>` is an import's folder; in a package it is an exported service, compared with a published
version. The output groups the differences:

- **Act on:** new required requirements, variables, props and hooks; changed hook or prop schemas;
  removed members, events or entity fields that the application's code names (read from its graph).
- **Removed** and **Added:** every other difference, by kind.

It exits 0 whatever it finds, writes nothing and adds no code; an unreachable registry or an unknown
version prints the registry's answer and exits non-zero. `--update` does not change the installed
version: the developer installs the version they choose with their package manager, then runs
`--update`. _Alternative:_ a blocking breaking-change report. Rejected for this change (D22).

### D29. `relkit service info` prints a contract

`relkit service info <package>[@<version>]` prints each export's props with their descriptions and
defaults, hooks and whether each is required, inferred requirements and drivers, variables with their
kinds, entities, public members, events and suggested mounts. Without a version it reads the installed
package, else the registry, as D28 does. Given an import's folder instead of a package, it also prints
the import's bindings. It needs nothing from the author beyond the contract the build already writes.

### D30. A provenance warning at import

`relkit add service --from` and `--update` read the installed version's registry metadata for a
provenance attestation and print one warning line when there is none, or when the registry cannot be
reached. The warning never blocks and changes nothing; the guide states that provenance says where a
package was built, not that its code is safe.

## Risks / Trade-offs

- **Instancing a descriptor may miss hidden state** (symbol-keyed or non-enumerable properties, as
  Better Auth's handler has) → the spike (0.1) instances every kind and runs it under two names in one
  process before any package work starts.
- **The name map adds a lookup per client access inside an import** → built once per member at
  activation; measured against the reload budget in 3.14.
- **Prefixed entity names may not survive a MikroORM diff with relations** → spike 0.3 on Postgres and
  SQLite; on failure the change stops at the gate.
- **Message string types can render badly or differ between TypeScript 5.9 and 7** → spike 0.4 and
  type tests that assert the diagnostic text.
- **Static environment reads miss indirect use** → passing `env` whole is an error, so the miss is
  loud in the author's check.
- **A package's rename of a column is a drop and an add in the application's diff** → the
  versioning guide lists it as a removed and an added column; the guide says so (open question 8).
- **Write denial does not cover raw SQL** → stated in D14 and in the guide.
- **Shared route code could change Better Auth by accident** → D24 forbids it, and the existing
  Better Auth suites run unedited in the gate.
- **Labs APIs can change in any release while packages pin a peer range** → the contract's
  `formatVersion` turns a mismatch into a coded error instead of undefined behaviour.
- **The change is large** → ten phases, each landing its own tests and docs; phase 0 is a gate.

## Migration Plan

Nothing existing changes for an application without an import. `examples/commerce` gains one import
and one migration; its data and applied migrations stay. Rollback is `relkit remove service` and
reverting the change; the added tables stay until a migration drops them.

## Open questions

Each has a default the tasks are written for. An answer that differs changes only the tasks named.

1. **Adopting existing tables.** Default: `--adopt-tables` renames unprefixed tables (D15, task 5.7).
2. **`context.props` as the name.** Default: keep it.
3. **Wrapping a hook's default.** Decided: an implementation receives `next` when the hook has a
   default (D7, task 3.9).
4. **Writes from the application to imported tables.** Default: never; go through the import's
   functions (D14).
5. **Logical labels for two entries of one kind.** Decided: in this change, as the plan's section 5.5
   (D11, task 3.6).
6. **Access rules.** Default: the `access` option of D19 (task 3.12). Without it, routes are the only
   place to protect an imported function.
7. **Raw SQL in exported services.** Default: an error (D14, task 1.9).
8. **Data migrations shipped by a package.** Default: not in this change.

## Spike result

Phase 0 ran on 2026-12-17 at `4cbf317f7`, with scratch tests that are removed. Every item is a go; the
design changes they caused are recorded in the decisions named.

| Item                  | Result | What it showed                                                                                                                                                                                                                                                                                                                                                                                                                                           | Decision changed                                                  |
| --------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 0.1 Instances         | Go     | A function, event, error, cache, bucket, task, job, channel, email and agent each ran under `moyasar.*` and `payments.*` in one process with no "already bound" error. A copied object does not work: see below.                                                                                                                                                                                                                                         | D8: instances come from the factory and its kept options          |
| 0.2 Name map          | Go     | Through the map, the cache key and the observed edge use `payments.idempotency`, `context.fail("moyasar.declined")` raises code `payments.declined`, and the nested call's span is `payments.charge` with the caller as parent.                                                                                                                                                                                                                          | D9: rewrite stored names and wrap the handler; no engine change   |
| 0.3 Prefixed entities | Go     | Two prefixes of `Payment` and `Refund` in one service: `relkit db migrate create` wrote four tables with foreign keys to their own prefix's table, on SQLite and Postgres 16; a second run, before and after `up`, wrote nothing.                                                                                                                                                                                                                        | D13: the prefix goes on the real table name (`payments_payments`) |
| 0.4 Option type       | Go     | Both compilers show each message (below).                                                                                                                                                                                                                                                                                                                                                                                                                | D10: the build writes the messages into the contract type         |
| 0.5 Environment pass  | Go     | On a copy of commerce's `orders` service with reads added in every form, the pass found all seven named reads (`context.env.X`, `relkit.env.X`, `env["X"]`, a destructured and renamed read, a destructured parameter, a read through an alias) and flagged the computed read, `env` passed whole and `process.env`, with no false finding. Commerce's services read no variable. Time on `examples/commerce/src` (89 files): 36–43 ms cold, 11 ms warm. | None                                                              |
| 0.6 MongoDB           | Go     | On `mongo:8.0` with MikroORM 7.2.13, a migration file created `payments_payments` and its two declared indexes; and with the prefixed entities registered, `up` created both prefixes' collections and indexes with a blank file.                                                                                                                                                                                                                        | D15: no snapshot file on MongoDB                                  |

Hidden state a copy would have to carry (0.1), beyond each kind's data fields:

- Every kind: the `Symbol.for("relkit.descriptor")` brand, and `id` and `ref` holding the unbound ID.
- Error: the descriptor is a class (`length`, `name`, `prototype` not enumerable); `create` closes over
  it, and its constructor reads the class's bound identity.
- Function: `asTool` and `asGraphNode`, not enumerable, which use `this`.
- Task: `trigger`, which closes over the original.
- Job: `taskName`, `trigger` over the original, and getters (`task`, `input`, `output`, `errors`,
  `progress`, `streams`, `execution`, `observation`) that look the task up by name.
- Agent: `clientContract` built with the ID at definition, fields the runtime adapter adds, and a
  reference to the adapter instead of the adapter.
- Side tables keyed by the object: the identity store, the descriptor-name index, failure details.

Option type messages (0.4), as each compiler prints them:

| Case                          | TypeScript 5.9.3                                                                                                                                                                        | TypeScript 7.0.2                                                                                                                                                                        |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No cache, none given          | `TS2345` … `Property 'cache' is missing in type '{ props: …; hooks: …; }' but required in type '{ readonly cache: "moyasar needs a cache: add an entry to defineApp({ cache })"; … }'.` | `TS2741: Property 'cache' is missing in type '{ props: …; hooks: …; }' but required in type '{ …; readonly cache: "moyasar needs a cache: add an entry to defineApp({ cache })"; … }'.` |
| No cache, one named           | `TS2322: Type '"requests"' is not assignable to type '"moyasar needs a cache: add an entry to defineApp({ cache })"'.`                                                                  | the same                                                                                                                                                                                |
| Three caches, none named      | `TS2345` … `required in type '{ readonly cache: "requests" \| "timeline" \| "sessions"; … }'.`                                                                                          | `TS2741` … `readonly cache: "requests" \| "sessions" \| "timeline"; …`                                                                                                                  |
| Three caches, unknown name    | `TS2322: Type '"other"' is not assignable to type '"requests" \| "timeline" \| "sessions"'.`                                                                                            | the same, with `"requests" \| "sessions" \| "timeline"`                                                                                                                                 |
| MongoDB only                  | `TS2345` … `Property 'database' is missing … required in type '{ …; readonly database: "moyasar needs a database service on postgres or sqlite: this application has none"; … }'.`      | `TS2741` with the same message                                                                                                                                                          |
| Required prop or hook missing | `TS2345` … `Property 'props' is missing …` (or `'hooks'`)                                                                                                                               | `TS2741: Property 'props' is missing …`                                                                                                                                                 |

One cache with nothing named, and three caches with one named, compile on both.

What the next phases must know:

- 1.7: the pass found reads through the handler's second parameter under any name; each handler form
  (middleware, event functions, tasks, jobs, tools) needs its context position named. It runs only in a
  package with an `export.ts`, after the check cache lookup.
- 3.1: the factories gain the kept-options symbol; field names are not option names (a bucket's
  `connection` is kept as `profile`, a job's `task` as `taskName`).
- 3.3 and 3.4: a job's task, a function's errors by name and an agent's tools are looked up by name
  globally at run time, so they are rewritten in the instance's options, not only in the context.
- 5.2: the entity runtime is read with the internal `entityRuntimeOf`; it is not public.
- 5.6: covered by `up` today; the task verifies it.
