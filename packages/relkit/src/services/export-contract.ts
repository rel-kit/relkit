/**
 * Keeps the contract the library build embeds in a built `export.ts` (design D3, Labs), so an
 * importing application reads it from the export it imports. The store is shared across package
 * copies.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { ExportContract } from "./export-contract.types.js";
import type { ExportedServiceAny } from "./export-service.types.js";

const contracts = sharedAcrossCopies(
  "exported-service-contracts@1",
  () => new WeakMap<ExportedServiceAny, ExportContract>(),
);

/**
 * Records the contract of a built export; the built `export.ts` calls it.
 * @param exported - The export.
 * @param contract - Its contract.
 * @returns The export.
 * @example attachExportContract(exported, contract);
 * @experimental
 */
export function attachExportContract<Exported extends ExportedServiceAny>(
  exported: Exported,
  contract: ExportContract,
): Exported {
  contracts.set(exported, Object.freeze(contract));
  return exported;
}

/**
 * The contract of a built export.
 * @param exported - The export.
 * @returns Its contract; undefined for an export that was not built as a library.
 * @example exportContractOf(exported)?.requirements;
 * @experimental
 */
export function exportContractOf(exported: ExportedServiceAny): ExportContract | undefined {
  return contracts.get(exported);
}
