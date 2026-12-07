/**
 * The migrations a build lists for each database service of `relkit/database`: the migration
 * files in `migrations` beside the service's `service.ts`, in order. The manifest imports them, so
 * the bundler carries them into the server and the migrate entry, which then know what is pending
 * without the source tree. A service with no migration folder lists none, and an application with
 * no such service gets no `databaseMigrations` entry, so its manifest is unchanged.
 */
import { readdirSync } from "node:fs";
import { join, posix } from "node:path";
import type { ManifestGenerationInput } from "./generate-manifest.js";
import type { ImportBinding } from "./generate-manifest-utils.js";
import type { NormalizedDescriptor } from "./normalize-types.js";

/** A migration file: TypeScript or JavaScript, not a declaration. */
const MIGRATION_FILE = /^(?!.*\.d\.ts$).+\.(?:ts|js)$/;

/**
 * Whether a service descriptor is a database service of `relkit/database`.
 * @param descriptor - A service descriptor.
 * @returns True when its capability lists entities.
 */
function isDatabaseService(descriptor: NormalizedDescriptor): boolean {
  const capability = (descriptor.value as { capability?: { kind?: unknown; entities?: unknown } })
    ?.capability;
  return capability?.kind === "database" && Array.isArray(capability.entities);
}

/**
 * Lists the migration modules of each database service.
 * @param services - The service descriptors.
 * @param input - The compiler input, for the project root.
 * @returns Portable module paths in order, by service id.
 */
export function databaseMigrationModules(
  services: readonly NormalizedDescriptor[],
  input: ManifestGenerationInput,
): ReadonlyMap<string, readonly string[]> {
  const result = new Map<string, readonly string[]>();
  if (input.projectRoot === undefined) return result;
  for (const service of services.filter(isDatabaseService)) {
    const folder = posix.join(posix.dirname(service.source.file), "migrations");
    let files: string[];
    try {
      files = readdirSync(join(input.projectRoot, folder));
    } catch {
      continue;
    }
    const modules = files
      .filter((file) => MIGRATION_FILE.test(file))
      .sort()
      .map((file) => posix.join(folder, file));
    if (modules.length > 0) result.set(service.id, modules);
  }
  return result;
}

/**
 * Renders each service's list as `[{ name, module }]` over the imported migration modules.
 * @param migrations - Module paths by service id.
 * @param bindings - Import aliases by module path.
 * @returns Expressions by service id.
 */
export function databaseMigrationExpressions(
  migrations: ReadonlyMap<string, readonly string[]>,
  bindings: ReadonlyMap<string, ImportBinding>,
): ReadonlyMap<string, string> {
  return new Map(
    [...migrations].map(([id, modules]) => [
      id,
      `[${modules
        .map((module) => {
          const name = posix.basename(module).replace(/\.(?:ts|js)$/, "");
          return `{ name: ${JSON.stringify(name)}, module: ${bindings.get(module)!.alias} }`;
        })
        .join(", ")}]`,
    ]),
  );
}
