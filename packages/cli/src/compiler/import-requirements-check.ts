/**
 * `relkit check` for the requirements of imports (design D10 and D11, Labs): each import's contract
 * needs, as the evaluator records them on the import's service, against the entries `defineApp`
 * declares. Startup runs the same rule from `relkit/services`; an application without an
 * import adds nothing.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { importRequirementIssues, type ImportRequirementInput } from "relkit/services";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { storedIdOf } from "./context-registry-identities.js";
import { entryNames } from "./normalize-stores.js";
import { isRecord } from "./normalize-utils-values.js";

/**
 * The diagnostics of import requirements the application's entries do not meet.
 * @param descriptors - Extracted descriptors.
 * @param application - The application descriptor's value.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns One error per unmet kind or label; none without an import.
 * @experimental
 */
export function importRequirementDiagnostics(
  descriptors: readonly ExtractedDescriptor[],
  application: unknown,
  identities: ReadonlyMap<string, string>,
): readonly Diagnostic[] {
  const imports = descriptors.flatMap((entry) => {
    const input = inputOf(entry, storedIdOf(identities, entry));
    return input === undefined ? [] : [{ entry, input }];
  });
  if (imports.length === 0) return [];
  const entriesOf = (capability: string) => entryNames(application, capability);
  return imports.flatMap(({ entry, input }) =>
    importRequirementIssues([input], entriesOf).map((issue) =>
      createDiagnostic({
        code: issue.code,
        severity: "error",
        message: issue.message,
        location: {
          file: entry.source.file,
          line: entry.source.line,
          column: entry.source.column,
        },
      }),
    ),
  );
}

/** The rule's input from an import's service snapshot, or nothing for any other descriptor. */
function inputOf(entry: ExtractedDescriptor, service: string): ImportRequirementInput | undefined {
  const metadata: unknown =
    entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
  if (!isRecord(metadata) || !isRecord(metadata["import"])) return undefined;
  const record = metadata["import"];
  const requirements = Array.isArray(record["requirements"]) ? record["requirements"] : [];
  return {
    service,
    packageName: typeof record["package"] === "string" ? record["package"] : "",
    requirements: requirements.flatMap((requirement: unknown) =>
      isRecord(requirement) &&
      typeof requirement["kind"] === "string" &&
      Array.isArray(requirement["labels"])
        ? [
            {
              kind: requirement["kind"],
              labels: requirement["labels"].filter(
                (label: unknown): label is string => typeof label === "string",
              ),
            },
          ]
        : [],
    ),
    options: isRecord(record["entries"]) ? record["entries"] : {},
  };
}
