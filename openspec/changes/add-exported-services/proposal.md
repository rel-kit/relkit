# Exported services

## Why

A RelKit service cannot leave the application it was written in. A payments, notifications or content
service that several applications need is copied between them, or wrapped by hand as an integration
with its own tables, routes and settings. The one service that does ship as a package, Better Auth, is
wired into the compiler by name in about twenty places, so nobody else can do what it does.

The owner's plan ("Import And Export Plan", 2026-12-15) asks for a pair of calls: `exportService` in
the package and `importService` in the application. Reading the working tree at 1.3.1 confirmed the
direction and found what the plan has to settle before it can be built:

- **A descriptor has one name for its life.** Identity is bound once per object and a second binding
  throws. An export mounted under the application's folder name, or mounted twice, needs its own
  descriptor objects per import.
- **Package code is compiled with its own names.** `context.cache.moyasar.idempotency` stays in the
  published JavaScript when the application calls the service `payments`.
- **Nothing reads requirements from source today.** The compiler does not see `context.env.X`, lists
  no database driver in the registry, scans for no entity file and builds no library.
- **Nothing limits who writes a table.** There is no table prefix and no per-service write rule.

## What Changes

- **`exportService(service, options)`** in `src/services/<name>/export.ts`, its default export. The service
  keeps the normal layout; `defineService` gains only a `middleware` list (below). The author declares
  only `props`, `hooks`, metadata, narrower database drivers and development values.
- **Inferred requirements.** Cache, storage, database and its drivers, realtime, jobs, durable events,
  email, model, environment variables, entities, middleware, suggested mounts and sibling services are read from the
  service's graph. `relkit check` in the package fails on what cannot be inferred or carried. A
  service that needs two entries of one kind names them with logical labels (`connection: "rates"`),
  and the import maps each label to an entry of the application.
- **`props` and `hooks`.** `props` is a schema of plain values, read as `context.props`. A hook is a
  function the application writes and the package calls, listed under the new dependency kind
  `hooks` and called as `context.hooks.<service>.<name>`. An implementation of a hook with a default
  receives `next`, which runs the default.
- **A library build.** In a project with exported services `relkit build` writes `dist/` with the
  compiled service, its embedded contract and declarations that carry the contract, so the importing
  application needs no scan of the package. The contract snapshot is written to
  `.relkit/generated/contract.json`, beside the graph and manifest every project already gets.
- **`importService(exported, options)`** in `src/services/<folder>/service.ts`. The folder decides the
  service's name. The options are typed from the contract and the application's own entries: a
  missing cache, a database on an unsupported driver, a missing required prop or hook is a type error
  with a readable message, and `relkit check` and startup enforce the same.
- **Names.** Outside an imported service everything uses the folder's name (`payments.createPayment`,
  `payments.paid`, `payments.declined`). Inside it the package's code keeps its own names.
- **Data.** The export's entities join the application's database service under a prefix
  (`payments_payment`). The application reads them typed and read-only; only the imported service
  writes them. Migrations stay the application's and come from the existing entity diff, including
  for MongoDB.
- **Middleware and routes are mounted by name.** A service can own middleware:
  `defineMiddleware({ handler })` without a path in `src/services/<name>/middleware/`, named
  `<service>.<word>` and listed in `defineService({ middleware })`. It runs only where an application
  file mounts it by name, `defineMiddleware("*", "analytics.track")` in `src/routes/middleware/`, as a
  route file mounts a function by name. An import is served over HTTP the same way: the application's
  route files name its functions. `importService` has no route or middleware options.
- **Suggested mounts.** The package's own route and middleware files that name only an exported
  service are recorded in the contract as suggestions. `exportService` declares nothing for them. The
  CLI offers each one when importing and writes the file for each one the developer accepts; nothing is
  mounted without a file.
- **Conflicts fail.** A member, table or variable that an import would share with the
  application or another import is an error in the check and at startup. Nothing is overwritten.
- **Several services per package** that may depend on each other, and several imports of one export.
- **CLI.** `create-relkit --export`, `relkit add service --export`,
  `relkit add service <name> --from <package>` with `--export <service>`, `--all`, `--update`,
  `--adopt-tables`, `--middleware`, `--routes` and `--yes`, `relkit add middleware`, and
  `relkit remove service`. The import asks before it mounts any middleware or route.
  `relkit service diff <name> --to <version>` shows what a version changes without installing it and
  blocks nothing; `relkit service info` prints a contract; the import warns when a version has no
  provenance.
- **Versioning guidance.** The guide states which contract changes break importers. An automatic
  breaking-change report is a later change, as the plan says.
- **Better Auth is not touched.** `defineBetterAuthService`, its mount, its code and its tests stay as
  they are. Moving it onto the import path is a later change.
- **Proof.** `examples/relkit-moyasar` is imported by `examples/commerce`, and by one application
  outside the repository.
- **Inspector, testing and docs.** Imported services are marked with their package and bindings;
  `@relkit/testing` takes `props` and hook replacements; two guides and an error page per new code.

Everything new is **Labs** and carries `@experimental`. Nothing here is breaking: an application that
imports no service compiles, checks and runs as before.

## Capabilities

### New Capabilities

- `exported-services`: what a package author declares and what is inferred, the rules an exported
  service must meet, development values, the library build and the contract.
- `imported-services`: mounting an export in an application: naming, typed options, requirements,
  props, hooks, environment, access rules, siblings, conflicts, upgrades and removal.

### Modified Capabilities

- `public-authoring`: the `hooks` dependency kind and `context.props`; middleware a service owns and
  middleware mounted by name.
- `compiler-graph`: discovery of exports and imports; imported members as graph nodes that record
  their package; the registry lists hooks, service-owned middleware, imports and each database service's driver.
- `domain-services`: an imported service is one service boundary with the export's public members.
- `application-configuration`: the selection rule starts with the entry an import names.
- `http-runtime`: a service's middleware runs only where a middleware file mounts it; an import is
  served only by the application's route files.
- `database-module`: imported entities join the bound database service under a prefix; read-only
  access from the application; writes outside a service's own tables are denied.
- `database-migrations`: imported entities are in the diff; a pending migration names the import;
  existing unprefixed tables can be adopted.
- `document-databases`: a MongoDB migration is written for imported entities.
- `cli-scaffolding`: the commands and flags for authoring, importing, updating and removing.
- `development-inspector`: imported services show their package, version, requirements and bindings;
  a service's middleware shows where it is mounted.

## Impact

- **Code:** `packages/relkit` (`services`, `functions`, `invocation`, `database`, `routes`,
  `runtime-hono`, `diagnostics/codes`, `graph`), `packages/cli` (compiler discovery and normalize
  passes, `check-probes`, the context registry, `commands/build*`, scaffolding, `cli-help-*`),
  `packages/create-relkit`, `packages/testing`, `packages/inspector` and
  `apps/inspector`.
- **Samples:** a new `examples/relkit-moyasar`; `examples/commerce` imports it and gains one
  migration. Its existing data and migration history stay.
- **Docs:** two guides, the CLI reference (generated), an error page per new code, the Labs row in
  `scripts/maturity-features.ts`.
- **Published surface:** new exports of `relkit/services`, one new option of `@relkit/testing`, two new
  forms of `defineMiddleware` (no path; a name) and the `middleware` list of `defineService`. No
  existing form changes type or behaviour.
- **Check cache:** the cache of `fast-start-and-build` gains the installed version of every imported
  package in its key.
- **Not affected:** `packages/better-auth` and every Better Auth special case, `defineApp`, `package.json` fields, applications without an
  import, the production server of such applications.
- **Order:** this change starts from `main` after `fast-start-and-build` is merged, because both edit
  the check path. It does not need `add-payload-content-service`.
