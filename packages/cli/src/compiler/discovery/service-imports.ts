/**
 * The imports a `service.ts` module exports (design D8 and D20, Labs), read the same way by the
 * check's evaluator and by `relkit env`: the service is named by its folder, and one `service.ts`
 * holds at most one import.
 */
import { camelCaseSegment } from "relkit/contracts";
import { isImportedService } from "relkit/services";

/** Where a service's `service.ts` is, grouped or flat, as project globs. */
export const SERVICE_FILES = ["src/services/*/service.ts", "src/*/service.ts"] as const;

const SERVICE_FILE = /^src\/(?:services\/)?[^/]+\/service\.ts$/u;

/**
 * Whether a project path is a service's `service.ts`, as `SERVICE_FILES` matches it.
 * @param file - A project-relative path.
 * @returns True for `src/services/<folder>/service.ts` or `src/<folder>/service.ts`.
 */
export function isServiceFile(file: string): boolean {
  return SERVICE_FILE.test(file.replaceAll("\\", "/"));
}

/**
 * The folder of a service module, which names an import.
 * @param file - The module's path, `.../<folder>/service.ts`.
 * @returns The folder, such as `payments-eu`.
 */
export function serviceFolderOf(file: string): string {
  return file.replaceAll("\\", "/").split("/").at(-2) ?? "";
}

/** A service module's imports. */
export interface ServiceImports {
  /** The application's service name: the folder, in camelCase. */
  readonly service: string;
  /** The export names that hold an import, sorted; at most one. */
  readonly containers: readonly string[];
}

/**
 * Finds the import a service module exports.
 * @param module - The module's namespace.
 * @param file - The module's project-relative path, `src/services/<folder>/service.ts`.
 * @returns The service name and the export that holds the import, if any.
 * @throws TypeError when the module exports more than one import.
 */
export function serviceImportsOf(
  module: Readonly<Record<string, unknown>>,
  file: string,
): ServiceImports {
  const containers = Object.keys(module)
    .sort()
    .filter((container) => isImportedService(module[container]));
  if (containers.length > 1)
    throw new TypeError(
      `${file} exports ${containers.length} imports (${containers.join(", ")}). Give each import a service folder of its own.`,
    );
  return { service: camelCaseSegment(serviceFolderOf(file)), containers };
}
