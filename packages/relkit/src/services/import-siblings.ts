/**
 * The siblings of an import (design D18, Labs). An export may call another export of its package by
 * the package's name, such as `moyasar.status`; in the application that name belongs to the folder
 * that imports `moyasar`. `services: { moyasar: "payments" }` names that folder, and without it the
 * one import of that export in the application is used. What knows every import of an application
 * (the generated manifest, the check's evaluator, `relkit env`) binds them all at once with
 * `bindImportSiblings` before any member is made; an import that was not bound reads `services` alone.
 */
import { camelCaseSegment } from "../contracts/names.js";
import { exportContractOf } from "./export-contract.js";
import { ImportOptionInvalidError, ImportSiblingMissingError } from "./import-errors.js";
import { byCodeUnit } from "./import-names.js";
import type { ImportState } from "./import-state.types.js";
import { boundSiblingsOf, importStateOf, keepImportSiblings } from "./import-states.js";

/** An import with the service name it has in the application. */
interface NamedImport {
  readonly state: Readonly<ImportState>;
  readonly name: string;
}

/**
 * One import of an application, as `bindImportSiblings` takes it.
 * @experimental
 */
export interface ImportSiblingBinding {
  /** The value `importService` returned. */
  readonly descriptor: object;
  /** Its service name: its folder in camelCase. */
  readonly service: string;
}

/**
 * Binds the siblings of an application's imports.
 * @param input - `imports`: every import of the application, each sibling's candidates; `targets`:
 *   the imports to bind, by default all of them, so that one folder's evaluation fails only with its
 *   own sibling's error.
 * @throws ImportSiblingMissingError when no import serves a sibling or `services` names a folder that
 *   does not import it; ImportOptionInvalidError when several do and `services` does not choose.
 * @example
 * ```ts
 * import { bindImportSiblings } from "relkit/services";
 * // In an application, each is what `importService` returned in that folder's service.ts;
 * // a value that is not an import is skipped.
 * const payments = {};
 * const billing = {};
 * // In the generated manifest, before any member is made:
 * bindImportSiblings({
 *   imports: [
 *     { descriptor: payments, service: "payments" },
 *     { descriptor: billing, service: "billing" },
 *   ],
 * });
 * ```
 * @experimental
 */
export function bindImportSiblings(input: {
  readonly imports: readonly ImportSiblingBinding[];
  readonly targets?: readonly object[];
}): void {
  const named = input.imports.flatMap(({ descriptor, service }): NamedImport[] => {
    const state = importStateOf(descriptor);
    return state === undefined ? [] : [{ state, name: service }];
  });
  const targets = input.targets?.flatMap((target) => importStateOf(target) ?? []);
  for (const { state, name } of named)
    if (siblingWords(state).length > 0 && (targets === undefined || targets.includes(state)))
      keepImportSiblings(state, resolved(state, name, named));
}

/**
 * The sibling names of an import: each package service it calls, with the application's name.
 * @param state - The import.
 * @param name - Its service name.
 * @returns The names `bindImportSiblings` resolved, else those `services` gives.
 * @throws ImportSiblingMissingError when a sibling is neither bound nor named in `services`.
 * @experimental
 */
export function siblingsOf(
  state: Readonly<ImportState>,
  name: string,
): ReadonlyMap<string, string> {
  if (siblingWords(state).length === 0) return new Map();
  return boundSiblingsOf(state) ?? resolved(state, name, undefined);
}

/**
 * The siblings an import's contract records.
 * @param state - The import.
 * @returns The package service names it calls.
 */
function siblingWords(state: Readonly<ImportState>): readonly string[] {
  return exportContractOf(state.exported)?.siblings ?? [];
}

/**
 * Each sibling's service name: the folder `services` gives, else the one import of the sibling.
 * @param state - The import.
 * @param name - Its service name.
 * @param named - Every import of the application; undefined when they are not known.
 * @returns Each sibling's service name.
 */
function resolved(
  state: Readonly<ImportState>,
  name: string,
  named: readonly NamedImport[] | undefined,
): ReadonlyMap<string, string> {
  const chosen = state.options["services"] as Readonly<Record<string, unknown>> | undefined;
  const siblings = new Map<string, string>();
  for (const sibling of siblingWords(state)) {
    const folder = chosen?.[sibling];
    const serving = (named ?? []).filter(
      (other) =>
        other.state !== state &&
        other.state.packageName === state.packageName &&
        exportContractOf(other.state.exported)?.service === sibling,
    );
    const missing = (given?: string) =>
      new ImportSiblingMissingError({
        service: name,
        packageName: state.packageName,
        sibling,
        ...(given === undefined ? {} : { folder: given }),
      });
    if (typeof folder === "string") {
      const service = camelCaseSegment(folder);
      // Without the application's imports, the folder `services` names is taken as given.
      if (named !== undefined && !serving.some((other) => other.name === service))
        throw missing(folder);
      siblings.set(sibling, service);
    } else if (serving.length === 1) siblings.set(sibling, serving[0]!.name);
    else if (serving.length === 0) throw missing();
    else
      throw new ImportOptionInvalidError({
        packageName: state.packageName,
        option: `services.${sibling}`,
        detail: `is required, because ${serving
          .map((other) => other.name)
          .sort(byCodeUnit)
          .join(" and ")} each import ${sibling}`,
      });
  }
  return siblings;
}
