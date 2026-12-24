/**
 * `importService` (design D7, D8, D9 and D20, Labs): an application's `src/services/<folder>/service.ts`
 * mounts a built export with `export const <folder> = importService(exported, options)`. This file
 * holds the call and its types; `mount-export.ts` makes the service and its members.
 */
import { isExportedService } from "./export-service.js";
import type { ExportedServiceAny } from "./export-service.types.js";
import type { ImportHookDependencies, ImportOptions } from "./import-options.types.js";
import { mountExport } from "./mount-export.js";

/**
 * What `importService` returns: a service of this application holding the export's members.
 * @typeParam Exported - The imported export.
 * @experimental
 */
export interface ImportedService<Exported extends ExportedServiceAny = ExportedServiceAny> {
  readonly kind: "service";
  /** Type only: the export, for the generated registry. */
  readonly "~imported"?: Exported;
}

/**
 * Mounts a built export as a service of this application, named by its folder.
 * @typeParam Exported - The imported export.
 * @typeParam Dependencies - What each hook's handler lists, inferred from the call.
 * @param exported - The default export of a package's `export.ts`, as built by `relkit build`.
 * @param options - Props, hooks, entries, variables and access rules for this import.
 * @returns A service descriptor holding an instance of every member.
 * @throws TypeError when the value is not a built export; one of the coded import errors when the
 *   options do not match the export.
 * @example
 * ```ts
 * import { importService, type ExportedServiceAny } from "relkit/services";
 * // In service.ts: export const payments = importService(moyasar, { ... }),
 * // with moyasar from the package: import { moyasar } from "@acme/moyasar";
 * export const mountPayments = (moyasar: ExportedServiceAny) =>
 *   importService(moyasar, {
 *     props: { callbackUrl: "https://shop.example.com/paid" },
 *     hooks: {},
 *   });
 * ```
 * @experimental
 */
export function importService<
  const Exported extends ExportedServiceAny,
  const Dependencies = ImportHookDependencies<Exported>,
>(
  exported: Exported,
  ...options: {} extends ImportOptions<Exported>
    ? [
        options?: ImportOptions<
          Exported,
          Relkit.ApplicationConnections,
          Relkit.DatabaseDrivers,
          Relkit.ImportedFolders,
          Dependencies
        >,
      ]
    : [
        options: ImportOptions<
          Exported,
          Relkit.ApplicationConnections,
          Relkit.DatabaseDrivers,
          Relkit.ImportedFolders,
          Dependencies
        >,
      ]
): ImportedService<Exported>;
export function importService(exported: unknown, options: unknown = {}): object {
  if (!isExportedService(exported))
    throw new TypeError("importService takes the default export of a package's export.ts.");
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("importService options must be an object.");
  return mountExport(exported, options as Readonly<Record<string, unknown>>);
}
