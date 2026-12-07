/**
 * What `relkit db migrate create | up | down | status` needs from the application, loaded inside
 * the worker: `relkit.config.ts`, the database services of `relkit/database` (a `service.ts`
 * under `src/services/<name>` or `src/<name>` whose export is such a service, named by its
 * folder), the entry each one opens from, and the drivers. Every module is loaded from the
 * application's own dependencies, so the migration files and the service share one `relkit`.
 */
import { readdir, readFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { packageManagerCommands, projectPackageManager } from "create-relkit/package-manager";
import { sanitizeConfigMessage } from "./migration-diagnostics.js";
import { MigrateFailure } from "./migrate.schemas.js";
import { runtime } from "../runtime/index.js";

/** A database service of the application. */
export interface DatabaseTarget {
  /** Its folder name, which `--database` selects. */
  readonly id: string;
  /** The service declaration. */
  readonly service: object;
  /** Its migration folder: `migrations` beside its `service.ts`. */
  readonly folder: string;
}

/**
 * A usage or configuration failure (exit 2).
 * @param message - What to fix.
 * @returns The failure.
 */
export function usage(message: string): MigrateFailure {
  return new MigrateFailure({ code: "RELKIT_DB_CONFIG", exitCode: 2, message });
}

/**
 * Resolves an ESM subpath of a package the application declares, from the package's `exports`
 * `import` condition: RelKit's packages export no `require` condition, so `require.resolve` cannot.
 * @param root - The application root.
 * @param specifier - The module, such as `relkit/database/server`.
 * @returns The file path.
 * @throws Error when the package is not declared, installed or does not export the subpath.
 */
async function importPath(root: string, specifier: string): Promise<string> {
  const parts = specifier.split("/");
  const name = specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]!;
  const subpath = `.${specifier.slice(name.length)}`;
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as Record<
    string,
    Record<string, string> | undefined
  >;
  if (!["dependencies", "devDependencies"].some((field) => manifest[field]?.[name] !== undefined))
    throw new Error("Undeclared dependency");
  for (let directory = root; ; directory = dirname(directory)) {
    const base = join(directory, "node_modules", name);
    const text = await readFile(join(base, "package.json"), "utf8").catch(() => undefined);
    if (text !== undefined) {
      const entry = (JSON.parse(text) as { exports?: Record<string, unknown> }).exports?.[subpath];
      // RelKit's packages name the `import` condition; others, such as better-auth, only `default`.
      const pick = (value: unknown): string | undefined =>
        typeof value === "string"
          ? value
          : value !== null && typeof value === "object"
            ? (pick(Reflect.get(value, "import")) ?? pick(Reflect.get(value, "default")))
            : undefined;
      const exported = pick(entry);
      if (exported === undefined) throw new Error("Subpath not exported");
      return join(base, exported);
    }
    if (dirname(directory) === directory) throw new Error("Not installed");
  }
}

/**
 * Imports a module of the application's dependencies.
 * @param root - The application root.
 * @param specifier - The module, such as `relkit/database/migrations`.
 * @param name - The package to install when it is missing.
 * @returns The module namespace.
 * @throws MigrateFailure `RELKIT_DB_DEPENDENCY` when the package is not installed.
 */
export async function appModule(
  root: string,
  specifier: string,
  name: string,
): Promise<Record<string, any>> {
  let path: string;
  try {
    path = await importPath(root, specifier);
  } catch {
    throw new MigrateFailure({
      code: "RELKIT_DB_DEPENDENCY",
      exitCode: 2,
      message: `Install ${name} in this application with ${packageManagerCommands(projectPackageManager(root)).add} before migrating.`,
    });
  }
  return (await import(pathToFileURL(path).href)) as Record<string, any>;
}

/**
 * Loads `relkit.config.ts`.
 * @param root - The application root.
 * @returns The application descriptor.
 * @throws MigrateFailure `RELKIT_DB_CONFIG` with the config's sanitized message.
 */
export async function loadApplication(root: string): Promise<object> {
  const path = resolve(root, "relkit.config.ts");
  try {
    const module = (await import(pathToFileURL(path).href)) as { default?: unknown };
    if (typeof module.default !== "object" || module.default === null)
      throw new Error("relkit.config.ts must export defineApp(...) as its default");
    return module.default;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const missing = /Cannot find (?:package|module) '((?:@[^/']+\/)?[^/']+)/u.exec(message)?.[1];
    if (missing !== undefined && !missing.startsWith("."))
      throw new MigrateFailure({
        code: "RELKIT_DB_DEPENDENCY",
        exitCode: 2,
        message: `relkit.config.ts imports ${sanitizeConfigMessage(missing, root)}, which is not installed. Add it with ${packageManagerCommands(projectPackageManager(root)).add}, then migrate again.`,
      });
    const reason = sanitizeConfigMessage(
      error instanceof Error ? error.message : String(error),
      root,
    );
    throw usage(
      `Could not load relkit.config.ts: ${reason.replace(/\.$/u, "") || "it threw without a message"}. Run from the application root, and set the variables it reads.`,
    );
  }
}

/**
 * Whether a value is a database service of `relkit/database`.
 * @param value - An export.
 * @returns True for a service whose capability lists entities.
 */
function isDatabaseService(value: unknown): value is object {
  const capability = (value as { capability?: { kind?: unknown; entities?: unknown } } | null)
    ?.capability;
  return capability?.kind === "database" && Array.isArray(capability.entities);
}

/**
 * Finds the database services: a `service.ts` that declares one with `defineDatabase`.
 * @param root - The application root.
 * @returns The services by folder name.
 */
export async function databaseServices(root: string): Promise<DatabaseTarget[]> {
  const candidates: string[] = [];
  for (const base of [join(root, "src/services"), join(root, "src")]) {
    const entries = await readdir(base, { withFileTypes: true }).catch(() => []);
    for (const entry of entries)
      if (entry.isDirectory() && !["services", "routes", "platform"].includes(entry.name))
        candidates.push(join(base, entry.name, "service.ts"));
  }
  const found: DatabaseTarget[] = [];
  for (const file of candidates) {
    const text = await readFile(file, "utf8").catch(() => "");
    if (!text.includes("defineDatabase")) continue;
    const module = (await import(pathToFileURL(file).href)) as Record<string, unknown>;
    const service = Object.values(module).find(isDatabaseService);
    if (service !== undefined)
      found.push({
        id: basename(dirname(file)),
        service,
        folder: join(dirname(file), "migrations"),
      });
  }
  return found;
}

/**
 * Picks the service a run acts on.
 * @param services - The application's database services.
 * @param requested - `--database`.
 * @returns The service.
 * @throws MigrateFailure `RELKIT_DB_CONFIG` when none or several match.
 */
export function selectService(
  services: readonly DatabaseTarget[],
  requested: string | undefined,
): DatabaseTarget {
  if (services.length === 0)
    throw usage(
      "No database service of relkit/database was found: declare one with defineDatabase in src/services/<name>/service.ts.",
    );
  const names = services.map((item) => item.id).join(", ");
  if (requested !== undefined) {
    const match = services.find((item) => item.id === requested);
    if (match === undefined)
      throw usage(`No database service "${requested}"; the services are ${names}.`);
    return match;
  }
  if (services.length > 1)
    throw usage(
      `The application has several database services (${names}): pass --database <service>.`,
    );
  return services[0]!;
}

/**
 * The drivers of an entry: the runtime's SQLite dialect, or the driver of `@relkit/postgres` or
 * `@relkit/mysql` or `@relkit/mongodb`.
 * @param root - The application root.
 * @param adapterId - The entry function.
 * @returns The activation's driver sources.
 */
export async function driverSources(root: string, adapterId: string) {
  if (adapterId === "sqlite") {
    const module = await appModule(
      root,
      `relkit/runtime/${runtime.name === "bun" ? "bun" : "node"}/sqlite`,
      "relkit",
    );
    return { sqliteDialect: (path: string) => module.sqliteDialect(path) as object };
  }
  if (adapterId === "postgres") {
    const module = await appModule(root, "@relkit/postgres/database", "@relkit/postgres");
    return { postgresDriver: async () => module as { driver: object } };
  }
  if (adapterId === "mysql") {
    const module = await appModule(root, "@relkit/mysql/database", "@relkit/mysql");
    return { mysqlDriver: async () => module as { driver: object } };
  }
  if (adapterId === "mongo") {
    const module = await appModule(root, "@relkit/mongodb/database", "@relkit/mongodb");
    return { mongoDriver: async () => module as { driver: object } };
  }
  throw usage(`relkit db migrate cannot open a ${adapterId}() entry yet.`);
}
