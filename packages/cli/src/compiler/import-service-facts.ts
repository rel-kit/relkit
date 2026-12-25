/**
 * What the graph's node of an imported service carries (design D26, Labs): its package, version and
 * export, the entry bound to each requirement, its variables by name, its hooks and its props. The
 * evaluator records the import's needs on its service snapshot; here each requirement is bound by the
 * rules startup uses (`importRequirementBindings`, and `chooseImportDatabase` for the database), and
 * the result is kept as `imported` for the service node. An application without an import is
 * returned as it is.
 */
import type { ImportedServiceFacts } from "relkit/graph";
import { chooseImportDatabase, importRequirementBindings } from "relkit/services";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { importDatabaseCandidates } from "./import-database-nodes.js";
import { entryNames } from "./normalize-stores.js";
import { isRecord } from "./normalize-utils-values.js";

type Requirement = { readonly kind: string; readonly labels: readonly string[] };
type Binding = ImportedServiceFacts["bindings"][number];

/**
 * Adds the facts of each import to its service snapshot's metadata, as `imported`.
 * @param extracted - Extracted descriptors.
 * @returns The descriptors, with each import's service extended.
 * @experimental
 */
export function withImportedServiceFacts(
  extracted: readonly ExtractedDescriptor[],
): readonly ExtractedDescriptor[] {
  if (!extracted.some((entry) => importOf(entry) !== undefined)) return extracted;
  const application = extracted.find((entry) => entry.descriptor.kind === "app")?.descriptor
    .metadata;
  const candidates = importDatabaseCandidates(extracted);
  const entriesOf = (capability: string) => entryNames(application, capability);
  return extracted.map((entry) => {
    const record = importOf(entry);
    if (record === undefined) return entry;
    const facts = factsOf(record, entriesOf, candidates);
    const metadata = entry.descriptor.metadata as Readonly<Record<string, unknown>>;
    return {
      ...entry,
      descriptor: { ...entry.descriptor, metadata: { ...metadata, imported: facts } },
    } as unknown as ExtractedDescriptor;
  });
}

/** The facts of one import, from what the evaluator recorded on its service snapshot. */
function factsOf(
  record: Readonly<Record<string, unknown>>,
  entriesOf: (capability: string) => readonly string[],
  candidates: ReturnType<typeof importDatabaseCandidates>,
): ImportedServiceFacts {
  const service = String(record["service"] ?? "");
  const packageName = String(record["package"] ?? "");
  const options = isRecord(record["entries"]) ? record["entries"] : {};
  const requirements = requirementsOf(record);
  const bindings = [
    ...importRequirementBindings(
      { service, packageName, requirements: requirements.filter(isNotDatabase), options },
      entriesOf,
    ),
    ...databaseBinding(record, requirements, candidates),
  ];
  return {
    package: packageName,
    version: String(record["version"] ?? ""),
    export: String(record["export"] ?? ""),
    bindings,
    variables: (Array.isArray(record["variables"]) ? record["variables"] : []).flatMap(
      (variable: unknown) =>
        isRecord(variable) && typeof variable["source"] === "string" ? [variable["source"]] : [],
    ),
    hooks: Array.isArray(record["hooks"]) ? (record["hooks"] as ImportedServiceFacts["hooks"]) : [],
    props: isRecord(record["props"]) ? record["props"] : {},
  };
}

/**
 * The database service an import is bound to, by `chooseImportDatabase`, when it needs a database or
 * brings entities; none when no service can serve it (the check reports that).
 */
function databaseBinding(
  record: Readonly<Record<string, unknown>>,
  requirements: readonly Requirement[],
  candidates: ReturnType<typeof importDatabaseCandidates>,
): readonly Binding[] {
  const requirement = requirements.find((entry) => !isNotDatabase(entry));
  if (requirement === undefined && !Array.isArray(record["entities"])) return [];
  const chosen = chooseImportDatabase(
    String(record["service"] ?? ""),
    String(record["package"] ?? ""),
    record["database"],
    strings(record["drivers"]),
    candidates,
  );
  if ("code" in chosen) return [];
  return [{ kind: "database", label: requirement?.labels[0] ?? "default", entry: chosen.name }];
}

/** Whether a requirement is served by an entry rather than a database service. */
function isNotDatabase(requirement: Requirement): boolean {
  return requirement.kind !== "database";
}

/** What the evaluator records on an import's service snapshot; undefined for any other descriptor. */
function importOf(entry: ExtractedDescriptor): Readonly<Record<string, unknown>> | undefined {
  const metadata: unknown =
    entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
  if (!isRecord(metadata) || !isRecord(metadata["import"])) return undefined;
  const record = metadata["import"];
  // The facts say what a package brings; a service RelKit ships comes from none.
  if (record["builtIn"] === true) return undefined;
  return Array.isArray(record["requirements"]) ? record : undefined;
}

/** The contract's requirements as the evaluator recorded them. */
function requirementsOf(record: Readonly<Record<string, unknown>>): readonly Requirement[] {
  const requirements = Array.isArray(record["requirements"]) ? record["requirements"] : [];
  return requirements.flatMap((requirement: unknown) =>
    isRecord(requirement) && typeof requirement["kind"] === "string"
      ? [{ kind: requirement["kind"], labels: strings(requirement["labels"]) }]
      : [],
  );
}

/** The strings of a list. */
function strings(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item: unknown): item is string => typeof item === "string")
    : [];
}
