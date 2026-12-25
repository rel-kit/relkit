/**
 * `relkit check` for the entities of imports (design D11 and D13, Labs). The evaluator records on
 * each import the graph nodes of its entities under the import's prefix; here each import is bound
 * to a database service by the rule startup and `relkit db migrate` use, and its nodes are added to
 * that service's entities, so the graph, the generated types and the Inspector list them. An
 * imported table, entity or accessor that is already taken is `RELKIT_SERVICE_IMPORT_CONFLICT`; an
 * import that no database service can serve is reported as its requirement. An application without
 * an import that has entities is returned as it is.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { camelCaseSegment } from "relkit/contracts";
import { chooseImportDatabase, driverOf } from "relkit/services";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { isDatabaseService } from "./context-registry-capabilities.js";
import { entryNames } from "./normalize-stores.js";
import { isRecord } from "./normalize-utils-values.js";

type Node = Readonly<Record<string, unknown>> & {
  readonly name: string;
  readonly entity: string;
  readonly table: string;
};

/**
 * Adds the entities of each import to the database service it is bound to.
 * @param extracted - Extracted descriptors.
 * @returns The descriptors, with database services' entities extended, and the diagnostics.
 * @experimental
 */
export function withImportedEntityNodes(extracted: readonly ExtractedDescriptor[]): {
  readonly extracted: readonly ExtractedDescriptor[];
  readonly diagnostics: readonly Diagnostic[];
} {
  const imports = extracted.flatMap((entry) => {
    const record = importOf(entry);
    return record === undefined ? [] : [{ entry, record }];
  });
  if (imports.length === 0) return { extracted, diagnostics: [] };
  const candidates = importDatabaseCandidates(extracted);
  const added = new Map<ExtractedDescriptor, Node[]>();
  const diagnostics: Diagnostic[] = [];
  for (const { entry, record } of imports) {
    const chosen = chooseImportDatabase(
      String(record["service"] ?? ""),
      String(record["package"] ?? ""),
      record["database"],
      (record["drivers"] as readonly string[] | undefined) ?? [],
      candidates,
    );
    if ("code" in chosen) {
      diagnostics.push(diagnosticAt(entry, chosen.code, chosen.message));
      continue;
    }
    const nodes = record["entities"] as readonly Node[];
    const target = chosen.descriptor;
    added.set(target, [...(added.get(target) ?? []), ...nodes]);
    diagnostics.push(...conflicts(entry, target, added.get(target)!, nodes));
  }
  return {
    extracted: extracted.map((entry) => {
      const nodes = added.get(entry);
      if (nodes === undefined) return entry;
      const metadata = entry.descriptor.metadata as Readonly<Record<string, unknown>>;
      const capability = capabilityOf(entry);
      const own = capability["entities"] as readonly Node[];
      return {
        ...entry,
        descriptor: {
          ...entry.descriptor,
          metadata: { ...metadata, capability: { ...capability, entities: [...own, ...nodes] } },
        },
      } as unknown as ExtractedDescriptor;
    }),
    diagnostics,
  };
}

/**
 * The application's database services as `chooseImportDatabase` reads them: each with its entry,
 * that entry's driver and whether it is the default.
 * @param extracted - Extracted descriptors.
 * @returns One candidate per database service, with its descriptor.
 * @experimental
 */
export function importDatabaseCandidates(extracted: readonly ExtractedDescriptor[]) {
  // The application's snapshot keeps its entries under `metadata`.
  const application = extracted.find((entry) => entry.descriptor.kind === "app")?.descriptor
    .metadata;
  const entries = entryNames(application, "database");
  const databases = extracted.filter((entry) => isDatabaseService(entry));
  return databases.map((entry) => {
    const capability = capabilityOf(entry);
    const connection = capability?.["connection"];
    const opens =
      typeof connection === "string" ? connection : entries.length === 1 ? entries[0] : "default";
    return {
      descriptor: entry,
      name: folderOf(entry),
      entry: opens,
      driver: driverOfEntry(application, opens),
      isDefault: capability?.["default"] === true || databases.length === 1,
    };
  });
}

/** The entity nodes an import's service snapshot records; undefined for any other descriptor. */
function importOf(entry: ExtractedDescriptor): Readonly<Record<string, unknown>> | undefined {
  const metadata: unknown =
    entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
  if (!isRecord(metadata) || !isRecord(metadata["import"])) return undefined;
  const record = metadata["import"];
  return Array.isArray(record["entities"]) ? record : undefined;
}

/** A taken table, entity name or accessor among the service's own and earlier imports' entities. */
function conflicts(
  entry: ExtractedDescriptor,
  database: ExtractedDescriptor,
  all: readonly Node[],
  nodes: readonly Node[],
): readonly Diagnostic[] {
  const capability = capabilityOf(database);
  const before = [
    ...(capability["entities"] as readonly Node[]),
    ...all.slice(0, all.length - nodes.length),
  ];
  return nodes.flatMap((node) =>
    (["table", "entity", "name"] as const).flatMap((field) => {
      const owner = before.find((other) => other[field] === node[field]);
      if (owner === undefined) return [];
      const holder = isRecord(owner["imported"])
        ? `the ${shortLabel(owner["imported"])}`
        : `the entity ${owner.entity}`;
      const label = field === "name" ? "accessor" : field;
      return [
        diagnosticAt(
          entry,
          "RELKIT_SERVICE_IMPORT_CONFLICT",
          `The ${label} ${node[field]} of the ${shortLabel(node["imported"])} is already taken by ${holder}.`,
          `Mount it under another folder name, such as src/services/${folderOf(entry)}Imported/service.ts.`,
        ),
      ];
    }),
  );
}

/** The mounted service that owns an entity node, without its package. */
function shortLabel(imported: unknown): string {
  const { service = "", builtIn = false } = isRecord(imported) ? imported : {};
  return `${builtIn === true ? "notifications service" : "import"} ${String(service)}`;
}

/** The `capability` of a service snapshot. */
function capabilityOf(entry: ExtractedDescriptor): Readonly<Record<string, unknown>> {
  const metadata: unknown = entry.descriptor.metadata;
  return isRecord(metadata) && isRecord(metadata["capability"]) ? metadata["capability"] : {};
}

/** The service name of a `src/services/<folder>/service.ts` descriptor. */
function folderOf(entry: ExtractedDescriptor): string {
  const parts = entry.reference.module.replaceAll("\\", "/").split("/");
  return camelCaseSegment(parts.at(-2) ?? "");
}

/** The driver of the application's entry, read as startup reads it. */
function driverOfEntry(application: unknown, entry: string | undefined): string | undefined {
  if (!isRecord(application) || !isRecord(application["database"]) || entry === undefined)
    return undefined;
  const profiles = application["database"]["profiles"];
  return driverOf(isRecord(profiles) ? profiles[entry] : undefined);
}

/** An error at the import's `service.ts`. */
function diagnosticAt(
  entry: ExtractedDescriptor,
  code: string,
  message: string,
  suggestion?: string,
): Diagnostic {
  return createDiagnostic({
    code,
    severity: "error",
    message,
    ...(suggestion === undefined ? {} : { suggestion }),
    location: { file: entry.source.file, line: entry.source.line, column: entry.source.column },
  });
}
