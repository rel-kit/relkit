/**
 * `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS` (design D3): a function or task that declares a dependency as a
 * map of imported descriptors. Reported once per definition by `relkit check`, at the level of
 * `check.deprecated`; the running application prints nothing.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { nameOfStoredId } from "relkit/contracts";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { dependencyMapText } from "./deprecation-texts.js";

export const DEPRECATED_DEPENDENCY_IMPORTS = "RELKIT_DEPRECATED_DEPENDENCY_IMPORTS";

/**
 * Reports every definition whose `dependencies` holds a map.
 * @param extracted - Extracted descriptors of the application.
 * @returns One warning per definition, with the lists that replace its maps where the IDs are known.
 */
export function dependencyMapDiagnostics(
  extracted: readonly ExtractedDescriptor[],
): readonly Diagnostic[] {
  return extracted.flatMap((entry) => {
    if (entry.descriptor.kind !== "function" && entry.descriptor.kind !== "task") return [];
    const metadata = entry.descriptor.metadata as { readonly dependencies?: unknown } | undefined;
    const dependencies = metadata?.dependencies;
    if (!isObject(dependencies)) return [];
    const maps = Object.entries(dependencies).filter(
      ([, value]) => isObject(value) && !Array.isArray(value),
    );
    if (maps.length === 0) return [];
    const text = dependencyMapText(
      maps.map(([kind, map]) => [
        kind,
        Object.values(map as object).map((value) => listedName(kind, storedId(value))),
      ]),
    );
    return [
      createDiagnostic({
        ...text,
        severity: "warning",
        location: { file: entry.source.file, line: entry.source.line, column: entry.source.column },
      }),
    ];
  });
}

/** The name a map entry is listed by; `…` when its stored ID gives none. */
function listedName(kind: string, id: string | undefined): string {
  if (id === undefined) return "…";
  if (id.includes(".") && !id.startsWith("unbound.")) return JSON.stringify(nameOfStoredId(id));
  return kind === "databases" ? JSON.stringify(id) : "…";
}

function storedId(value: unknown): string | undefined {
  if (!isObject(value)) return undefined;
  const ref = (value as { readonly ref?: unknown }).ref;
  const id = isObject(ref)
    ? (ref as { readonly id?: unknown }).id
    : (value as { readonly id?: unknown }).id;
  return typeof id === "string" ? id : undefined;
}

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;
