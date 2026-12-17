/** Codes `relkit check` and `relkit build` report for a service a package exports with `exportService` (Labs). */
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
    code: "RELKIT_SERVICE_EXPORT_RAW_SQL",
    title: "An exported service runs raw SQL",
    happened:
      "A file of an exported service runs raw SQL on the database, through `query`, `sql` or `execute`. The importing application renames an exported service's tables, so a table name written in SQL would be wrong there. The message names the file and the line.",
    fix: "Use the entity's repository methods through `context.database` instead of raw SQL.",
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
] as const satisfies readonly DiagnosticCodeEntry[];
