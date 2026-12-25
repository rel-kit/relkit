/**
 * Codes `relkit check` and `relkit build` report for a service a package exports with
 * `exportService`, and codes `relkit check` and server startup report for an application that
 * mounts one with `importService` (Labs).
 */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const exportedServiceCodes = [
  {
    code: "RELKIT_SERVICE_EXPORT_FILE",
    title: "An export.ts file has the wrong shape",
    happened:
      "A service's `export.ts` has no default export, has an export besides the default, default-exports something other than `exportService(...)`, or wraps a service other than the folder's own `./service`. Or its `props` or `hooks` are written inline. They live in their own modules, which must not import the service: `props` in `./props.ts` as `export const props`, and each hook in `./hooks/<word>.hook.ts` as `export const <word>`. This keeps the generated types from reading a handler's context in a loop. The message names the file and the problem. `RELKIT_EXPORT_DEFAULT` does not apply to `export.ts`.",
    fix: "Make `export default exportService(service, { … })` the file's only export, with `service` imported from `./service.js`, `props` from `./props.js` and each hook from `./hooks/<word>.hook.js`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_DRIVER_WIDENED",
    title: "An exported service lists a database driver its entities rule out",
    happened:
      "`database.drivers` in `exportService` lists a driver that a feature of the service's entities does not support, such as a vector index. `database.drivers` can only remove drivers from the set the entities allow. The message names the driver and the feature.",
    fix: "Remove the driver from `database.drivers`, or remove the feature from the entity.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_ENV_DYNAMIC",
    title: "An exported service reads a variable RelKit cannot name",
    happened:
      "A file of an exported service reads `context.env` (or a middleware's `relkit.env`) with a computed key, such as `context.env[name]`, or passes `env` whole to another function. RelKit lists the variables an exported service needs from the names it reads, so it cannot list this one. The message names the file and the line.",
    fix: "Read each variable by name, as `context.env.MOYASAR_SECRET_KEY`, and pass the values a helper needs instead of `env`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_PROCESS_ENV",
    title: "An exported service reads process.env",
    happened:
      "A file of an exported service reads `process.env`. The importing application supplies an exported service's variables through `context.env`, and RelKit cannot list a variable read from `process.env`. The message names the file and the line.",
    fix: "Declare the variable in the package's `defineEnv` and read it as `context.env.<NAME>`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_ENV_UNDEFINED",
    title: "An exported service reads a variable the package does not declare",
    happened:
      "A file of an exported service reads `context.env.<NAME>`, and the package's `defineEnv` has no variable of that name. RelKit takes each variable's kind, such as secret, string or URL, from `defineEnv`. The message names the variable and the file.",
    fix: "Add the variable to the package's `defineEnv` with its kind.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_HOOK_UNDECLARED",
    title: "A descriptor lists a hook the export does not declare",
    happened:
      "A descriptor of an exported service lists a hook under `dependencies.hooks` that `exportService` does not declare under `hooks`. The message names the descriptor and the hook.",
    fix: "Declare the hook with `exportService.hook` and add it to `hooks` in `export.ts`, or fix the name in `dependencies.hooks`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_HOOK_UNUSED",
    title: "An export declares a hook no descriptor lists",
    happened:
      "`exportService` declares a hook that no descriptor of the service lists under `dependencies.hooks`. The importer would still have to write it when it has no default. This is a warning.",
    fix: "List the hook in the `dependencies.hooks` of the descriptor that calls it, or remove it from `hooks` in `export.ts`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_CROSS_SERVICE",
    title: "An exported service depends on a service the package does not export",
    happened:
      "A descriptor of an exported service depends on another service of the package that has no `export.ts`. An importing application has no copy of that service. A dependency on another exported service of the same package is allowed. The message names the descriptor and the service.",
    fix: "Export the other service with its own `export.ts`, or move what the service needs into its own folder.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT",
    title: "An exported service imports a file outside its folder",
    happened:
      "A file of an exported service imports a file outside the service's own folder, such as one from `src/platform` or from another service's folder. Only plain helper modules under `src/lib/` may be shared. The message names the file and the import.",
    fix: "Move the code into the service's folder, or into a plain helper module under `src/lib/`. Reach another exported service by name through `dependencies`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_NOTIFICATION",
    title: "An exported service uses notifications",
    happened:
      "An exported service defines a notification, sends one, or is itself a notifications service. The users belong to the application that imports the service, which has one inbox for all of them and decides what they are told. `relkit check` reports it at the file. The message names the service and the notification.",
    fix: "Publish an event that says what happened, which the application can send a notification from. Or declare a hook in `export.ts`, which the application implements.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_SIBLING_ENTITY",
    title: "An exported service reads an entity of its sibling",
    happened:
      "A file of an exported service reads `context.database.<key>`, and the entity belongs to another exported service of the same package: its sibling. For example, `plans` reads `payments` from `moyasar`'s `entities/` folder. In an importing application each import sees only its own entities, so the read would find nothing. `relkit check` reports it and `relkit build` stops. The message names the entity, the sibling and the sibling's public functions.",
    fix: "Call a public function of the sibling that returns what the service needs, and list it under `dependencies.functions`. If the sibling has none, add one to it.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_RAW_SQL",
    title: "An exported service runs raw SQL",
    happened:
      "A file of an exported service runs raw SQL on the database, through `query`, `sql` or `execute`. The importing application renames an exported service's tables, so a table name written in SQL would be wrong there. The message names the file and the line.",
    fix: "Use the entity's repository methods through `context.database` instead of raw SQL.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_ENTITY_RELATION",
    title: "An exported service's entity relates to an entity outside its entities folder",
    happened:
      "An entity in `src/services/<name>/entities/` of an exported service relates, with `t.belongsTo` or `t.hasMany`, to an entity from another folder. An importing application gets a prefixed copy of the entities of that folder and nothing else of the package, so the relation would point at no table. `relkit check` reports it and `relkit build` stops. The message names the file, the entity and the file it comes from.",
    fix: "Relate only to entities in the service's `entities/` folder, or move the other entity there.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_DEV_VALUE",
    title: "A required prop or hook has no development value",
    happened:
      "A prop without a default, or a hook without a default, has no value under `dev` in `exportService`. The service needs it to run in its own project. `relkit check` reports this as a warning. The package's own server fails with this code when a handler reads `context.props` and `dev.props` fails the props schema, or calls a hook that has no default and no implementation in `dev.hooks`.",
    fix: "Add the value under `dev.props` or the implementation under `dev.hooks` in `export.ts`, or give the prop a default in `props.ts`.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_PROPS_OUTSIDE",
    title: "A handler outside an exported service reads props",
    happened:
      "A handler outside every service with an `export.ts` reads `context.props`, as a property, by bracket or as a destructured `{ props }`. Only the handlers of an exported service receive props. The message names the file and the line.",
    fix: "Move the handler into the exported service, or pass the value another way, such as an env var read from `context.env` or a constant.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_PEER",
    title: "A package that exports a service does not list relkit as a peer dependency",
    happened:
      "`relkit build` found an `export.ts`, so it builds a library, but `package.json` has no `relkit` under `peerDependencies`. The application that imports the package brings RelKit. A second copy installed with the package would run beside it and break its checks.",
    fix: "Move `relkit` to `peerDependencies` in `package.json`, and keep it in `devDependencies` so the package's own `relkit dev` runs.",
  },
  {
    code: "RELKIT_SERVICE_EXPORT_MEMBER_UNPLACED",
    title: "An exported service lists a member with no source file",
    happened:
      "`relkit build` of a service package found a member the export lists that has no module under the service's folder. An application that imports the service reads each member from its own file, so it could not reach this one. The build stops. The message names each member.",
    fix: "Define each member in a file of its own under `src/services/<name>/`, named by the naming convention, such as `functions/charge.function.ts` for `charge`.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_OPTION_INVALID",
    title: "An importService option names something the export does not have",
    happened:
      'An option given to `importService` does not match the package\'s export: a hook word the export does not declare, a hook without a `handler` function, an `env` key the contract does not list, an `env` value that is not an `envVar` builder such as `envVar.secret("NAME")`, an `access` key that is not a public function of the export, or no `services` choice when the export calls a sibling export that two or more folders import, such as `payments and paymentsEu each import moyasar`. `relkit check` and server startup load `service.ts`, so both stop. The message names the package and the option.',
    fix: 'Fix the option the message names: use a word, variable or function the export has, give each hook a `handler` function, and give each `env` key an `envVar` builder. For a sibling, name the folder that serves it, such as `services: { moyasar: "payments-eu" }` (https://relkit.dev/docs/build/services/import#siblings).',
  },
  {
    code: "RELKIT_SERVICE_IMPORT_CONFLICT",
    title: "An imported service shares a name with another owner",
    happened:
      "A name belongs to both an import and another owner. Either a file in the import's folder defines a member the import also has, such as `src/services/payments/functions/charge.function.ts` beside an import that has `payments.charge`, or the import reads an env variable under the same name as the application's `defineEnv` or another import. Or an entity of the import takes the table, entity name or accessor of an entity already in the database service it is bound to, such as the table `payments_payments`. Nothing is overridden. `relkit check` and server startup report it with both owners.",
    fix: 'For a member, rename the file or move it to a service folder of its own. For a variable, read it under another name in the `importService` call, such as `env: { MOYASAR_SECRET_KEY: envVar.secret("PAYMENTS_MOYASAR_SECRET_KEY") }`. For a table, entity or accessor, mount the import under another folder name: the folder is the prefix.',
  },
  {
    code: "RELKIT_SERVICE_IMPORT_SIBLING_MISSING",
    title: "An imported service calls a sibling the application does not import",
    happened:
      "An application imports an export that calls another export of the same package, its sibling, such as `plans` calling `moyasar.status`. No service folder of the application imports that sibling, or the `services` option of `importService` names a folder that does not import it. `relkit check` and server startup both stop. The message names the importing service, the package and the sibling. In the editor, the type of `services` shows what to import.",
    fix: 'Import the sibling from the same package in a service folder of its own, such as `src/services/payments/service.ts`. Or fix `services` to name a folder that imports it, such as `services: { moyasar: "payments" }`.',
  },
  {
    code: "RELKIT_SERVICE_IMPORT_REQUIREMENT",
    title: "An imported service needs an entry the application does not declare",
    happened:
      "The contract of an imported package needs an entry of a kind, such as cache, storage, realtime, jobs, events, email or model, and `defineApp` declares no entry that can serve it. Or the package has entities, and the application has no database service on a driver the package runs on, or none on the entry the import's `database` option names. `relkit check` and server startup both stop. The message names the import, the package and the kind.",
    fix: "Add an entry of that kind to `relkit.config.ts`. For a database, add a database service with `defineDatabase` on a driver the message lists.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_WRITE_DENIED",
    title: "Application code writes an imported entity",
    happened:
      "Application code, such as a function or a hook given to `importService`, called `insert`, `insertMany`, `update`, `updateMany`, `upsert`, `delete` or `deleteMany` on the repository of an imported entity, such as `context.database.paymentsPayments`. The application reads an import's tables; only the import's own members write them. Nothing was written. The types already refuse the call, so it comes from code that casts past them. Raw SQL through the application's own connection is not checked.",
    fix: "Call a function of the import that makes the change, or only read, with `findOne`, `findOneOrFail`, `findMany` or `count`.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID",
    title: "An imported service's props do not match its schema",
    happened:
      "The `props` given to `importService` in an application's `src/services/<folder>/service.ts` fail the props schema of the package's export: a prop without a default is missing, or a value has the wrong type. `relkit check` and server startup load `service.ts`, so both stop. The message names the package and the path of the prop.",
    fix: "Fix `props` in the `importService` call to match the export's props schema.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_HOOK_MISSING",
    title: "An imported service has no implementation for a required hook",
    happened:
      "The package's export declares a hook without a default, and the `hooks` given to `importService` have no entry for it. `relkit check` and server startup load `service.ts`, so both stop. The message names the package and the hook.",
    fix: "Add `hooks.<word>: { handler }` to the `importService` call.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION",
    title: "An imported package was built with a contract format this relkit does not read",
    happened:
      "`importService` read the contract `relkit build` wrote into the package, and its format is newer than the one this copy of relkit reads. The message names both formats.",
    fix: "Upgrade `relkit` in the application, or install a version of the package built for this one.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_RUNTIME_COPY",
    title: "An imported package installs its own copy of relkit",
    happened:
      "The package passed to `importService` loads its own copy of `relkit` instead of the application's. A second copy runs beside the application's and breaks its checks.",
    fix: "Declare `relkit` under `peerDependencies` in the package, so the application installs one copy.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_NOT_INSTALLED",
    title: "The package to import is not installed",
    happened:
      "`relkit add service <name> --from <package>` reads the package's contract from `node_modules`, and the package is not there. Nothing is written. The message gives the install command for the project's package manager.",
    fix: "Install the package with the command the message gives, then run the import again.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED",
    title: "An import needs a choice that was not given",
    happened:
      "`relkit add service --from` ran without a terminal and needs a choice no flag gave: which export of a package with several, which entry serves a requirement when several fit, or the value of a required prop. Nothing is written. The message lists what fits and the flag to pass.",
    fix: "Pass the flag the message names, such as `--export moyasar`, `--cache fast` or `--prop callbackUrl=https://shop.example.com/callback`, or run the command in a terminal to choose.",
  },
  {
    code: "RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT",
    title: "A suggested mount would overwrite a file",
    happened:
      "An import's suggested middleware or route would be written to a file that already exists, so it would replace a mount or a served method and path. Nothing is written. In a terminal the command asks for another route prefix, or offers to skip the middleware.",
    fix: "Pass the flag the message names: `--routes /<prefix>` for another prefix, or `--no-routes` or `--no-middleware` to skip the mount.",
  },
  {
    code: "RELKIT_SERVICE_REMOVE_NOT_IMPORT",
    title: "The service to remove is not an import",
    happened:
      "`relkit remove service <name>` names a service whose `service.ts` does not call `importService`, or a folder that does not exist. Nothing is changed.",
    fix: "Remove an application's own service by deleting its folder and the references to it by hand.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
