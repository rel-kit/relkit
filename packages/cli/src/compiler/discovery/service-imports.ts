/**
 * The imports a `service.ts` module exports (design D8 and D20, Labs), read the same way by the
 * check's evaluator and by `relkit env`: the service is named by its folder, and one `service.ts`
 * holds at most one import.
 */
import { camelCaseSegment } from "relkit/contracts";
import { isImportedService } from "relkit/services";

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
  const segments = file.replaceAll("\\", "/").split("/");
  const containers = Object.keys(module)
    .sort()
    .filter((container) => isImportedService(module[container]));
  if (containers.length > 1)
    throw new TypeError(
      `${file} exports ${containers.length} imports (${containers.join(", ")}). Give each import a service folder of its own.`,
    );
  return { service: camelCaseSegment(segments.at(-2) ?? ""), containers };
}
