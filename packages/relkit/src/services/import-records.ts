/**
 * The imports bound in this process (design D8 and D9, Labs), by the application's service name. An
 * import is recorded when its members are first made under that name, so the engine finds its props,
 * hooks and variables from the name of the descriptor it runs. Shared across package copies.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { ExportedServiceAny } from "./export-service.types.js";
import type { ImportNameMap } from "./import-instance.js";

/**
 * One import as the engine reads it.
 * @experimental
 */
export interface ImportRecord {
  /** The application's service name, such as `payments`. */
  readonly name: string;
  /** The package's own service name, such as `moyasar`. */
  readonly packageName: string;
  /** The export it imports. */
  readonly exported: ExportedServiceAny;
  /** The options given to `importService`. */
  readonly options: Readonly<Record<string, unknown>>;
  /** Package service names to the application's. */
  readonly map: ImportNameMap;
}

const records = sharedAcrossCopies("imported-services@1", () => new Map<string, ImportRecord>());

/**
 * Records an import under its service name, replacing an earlier one of that name, as when
 * `relkit dev` evaluates a changed `service.ts` again.
 * @param record - The import.
 * @experimental
 */
export function recordImport(record: ImportRecord): void {
  records.set(record.name, record);
}

/**
 * The import a name or stored ID belongs to.
 * @param name - A name such as `payments.charge`; only the service part is read.
 * @returns The import, when that service is one.
 * @experimental
 */
export function importRecordOf(name: string): ImportRecord | undefined {
  return records.get(name.split(".")[0] ?? "");
}
