/**
 * What `relkit db migrate create | up | down | status` needs from the application, loaded inside
 * the worker: `relkit.config.ts`, the database services of `relkit/database` (a `service.ts`
 * under `src/services/<name>` or `src/<name>` whose export is such a service, named by its
 * folder), the entry each one opens from, and the drivers. Every module is loaded from the
 * application's own dependencies, so the migration files and the service share one `relkit`.
 */
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { CliFailureError } from "../cli-errors.js";
import { fail, failWith } from "../cli-failure.js";
import { listOptionalFolder, readOptionalFile } from "../optional-files.js";
import { runtime } from "../runtime/index.js";
import { applicationFailure } from "../supervisor/application-failure.js";
import { appModule, modulePath } from "./application-modules.js";

const CONFIG = "RELKIT_DB_CONFIG";
const CONFIG_FILE = "relkit.config.ts";

/** The name of a package, alone or before a subpath. A path alias such as `@/platform` has none. */
const PACKAGE = /^(?:@[a-z\d-][\w.-]*\/)?[a-z\d][\w.-]*(?:\/|$)/iu;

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
export function usage(message: string): CliFailureError {
  return fail(CONFIG, message, 2);
}

/**
 * Loads `relkit.config.ts`.
 * @param root - The application root.
 * @returns The application descriptor.
 * @throws CliFailureError `RELKIT_DB_CONFIG` with the error of the config as its cause.
 */
export async function loadApplication(root: string): Promise<object> {
  const { default: application } = await importConfig(root);
  if (typeof application !== "object" || application === null) {
    throw usage("relkit.config.ts must export defineApp(...) as its default.");
  }

  return application;
}

async function importConfig(root: string): Promise<{ readonly default?: unknown }> {
  const path = resolve(root, CONFIG_FILE);
  // Without the file, the import that fails is one of RelKit, whose place is not the user's.
  if ((await readOptionalFile(path)) === undefined) {
    throw usage(`${CONFIG_FILE} was not found in ${root}.`);
  }

  try {
    return await import(pathToFileURL(path).href);
  } catch (error) {
    const specifier = unresolvedModule(error);
    if (specifier !== undefined && !(await startsInFolder(root, specifier))) {
      // Says whether the package is absent, broken or of another version.
      await modulePath(root, specifier);
    }

    throw failWith(
      {
        code: CONFIG,
        message: "relkit.config.ts could not be loaded.",
        causes: [applicationFailure(error, root)],
      },
      2,
    );
  }
}

/** The module of a package an import did not find. Node names it in the message alone, Bun also in a field. */
function unresolvedModule(error: unknown): string | undefined {
  if (
    !(typeof error === "object" && error !== null && "code" in error) ||
    error.code !== "ERR_MODULE_NOT_FOUND"
  ) {
    return undefined;
  }

  const { specifier, message = "" } = error as { specifier?: string; message?: string };
  const [, named] = /^Cannot find package '([^']+)'/u.exec(message) ?? [];
  const module = specifier ?? named;

  return module !== undefined && PACKAGE.test(module) ? module : undefined;
}

/** Whether an import such as `src/platform/db` names a folder of the application, not a package. */
async function startsInFolder(root: string, specifier: string): Promise<boolean> {
  const [first] = specifier.split("/");
  const entries = await listOptionalFolder(root);

  return entries.some((entry) => entry.isDirectory() && entry.name === first);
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
    const entries = await listOptionalFolder(base);
    for (const entry of entries)
      if (entry.isDirectory() && !["services", "routes", "platform"].includes(entry.name))
        candidates.push(join(base, entry.name, "service.ts"));
  }
  const found: DatabaseTarget[] = [];
  for (const file of candidates) {
    const text = await readOptionalFile(file);
    if (text?.includes("defineDatabase") !== true) continue;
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
 * @throws CliFailureError `RELKIT_DB_CONFIG` when none or several match.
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
    );
    return { sqliteDialect: (path: string) => module.sqliteDialect(path) as object };
  }
  if (adapterId === "postgres") {
    const module = await appModule(root, "@relkit/postgres/database");
    return { postgresDriver: async () => module as { driver: object } };
  }
  if (adapterId === "mysql") {
    const module = await appModule(root, "@relkit/mysql/database");
    return { mysqlDriver: async () => module as { driver: object } };
  }
  if (adapterId === "mongo") {
    const module = await appModule(root, "@relkit/mongodb/database");
    return { mongoDriver: async () => module as { driver: object } };
  }
  throw usage(`relkit db migrate cannot open a ${adapterId}() entry yet.`);
}
