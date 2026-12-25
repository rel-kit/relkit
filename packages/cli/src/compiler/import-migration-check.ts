/**
 * `relkit check` for the migrations of imports (design D15, Labs). Each database service that holds
 * an import's entities is compared with the schema its migrations last recorded, the
 * `.snapshot*.json` beside them: a table of the import that the snapshot lacks, or a column it
 * lacks after a package upgrade, or on MySQL a column it does not compare exactly although the
 * package needs it, is `RELKIT_DB_MIGRATION_PENDING`, naming the import and the
 * installed version. A service without a snapshot, such as one on MongoDB, is not compared; an
 * application without an imported entity reads nothing.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { mountLabel } from "relkit/services";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { importDatabaseCandidates } from "./import-database-nodes.js";
import { isRecord } from "./normalize-utils-values.js";

/** What the check reads of an imported entity's graph node. */
interface ImportedNode {
  readonly table: string;
  readonly imported: {
    readonly service: string;
    readonly package: string;
    readonly version: string;
    readonly columns: readonly string[];
    readonly exact?: readonly string[];
  };
}

/**
 * The diagnostics of imported tables and columns that no migration creates yet.
 * @param projectRoot - Absolute project root.
 * @param extracted - Extracted descriptors, with the imports' entities added to their databases.
 * @returns One error per import and missing table or set of columns; none without an import.
 * @experimental
 */
export function importMigrationDiagnostics(
  projectRoot: string,
  extracted: readonly ExtractedDescriptor[],
): readonly Diagnostic[] {
  return importDatabaseCandidates(extracted).flatMap(({ descriptor: database, driver }) => {
    const nodes = importedNodes(database);
    if (nodes.length === 0) return [];
    const folder = dirname(resolve(projectRoot, database.reference.module));
    const tables = snapshotTables(join(folder, "migrations"));
    if (tables === undefined) return [];
    return nodes.flatMap((node) => {
      const columns = tables.get(node.table);
      const missing =
        columns === undefined
          ? undefined
          : node.imported.columns.filter((column) => !columns.has(column));
      // Off MySQL every column is compared exactly.
      const inexact =
        driver !== "mysql"
          ? []
          : (node.imported.exact ?? []).filter((column) => columns?.get(column) === false);
      if (missing?.length === 0 && inexact.length === 0) return [];
      const { service, package: name, version } = node.imported;
      const what = neededBy(node.table, missing, inexact);
      return [
        createDiagnostic({
          code: "RELKIT_DB_MIGRATION_PENDING",
          severity: "error",
          message: `The ${mountLabel(service, name, `${name} ${version}`)} needs ${what}, which no migration of ${relative(projectRoot, folder) || "."} creates.`,
          suggestion: "Run relkit db migrate create, then relkit db migrate up.",
          location: {
            file: database.source.file,
            line: database.source.line,
            column: database.source.column,
          },
        }),
      ];
    });
  });
}

/** The entity nodes an import added to a database service's snapshot. */
function importedNodes(database: ExtractedDescriptor): readonly ImportedNode[] {
  const metadata: unknown = database.descriptor.metadata;
  const capability = isRecord(metadata) ? metadata["capability"] : undefined;
  const nodes = isRecord(capability) ? capability["entities"] : undefined;
  return Array.isArray(nodes)
    ? nodes.filter(
        (node: unknown): node is ImportedNode =>
          isRecord(node) && typeof node["table"] === "string" && isRecord(node["imported"]),
      )
    : [];
}

/** Names columns in a message. */
function columnsOf(table: string, columns: readonly string[]): string {
  const names = columns.map((column) => `${table}.${column}`).join(", ");
  return `the column${columns.length === 1 ? "" : "s"} ${names}`;
}

/**
 * Each table of the folder's migration snapshot, with its columns and whether each has a collation
 * of its own; undefined without a snapshot.
 */
function snapshotTables(
  folder: string,
): ReadonlyMap<string, ReadonlyMap<string, boolean>> | undefined {
  if (!existsSync(folder)) return undefined;
  const files = readdirSync(folder).filter((file) => /^\.snapshot.*\.json$/u.test(file));
  if (files.length === 0) return undefined;
  const tables = new Map<string, ReadonlyMap<string, boolean>>();
  for (const file of files) {
    const parsed = parsedJson(readFileSync(join(folder, file), "utf8"));
    // A snapshot that does not parse skips the check: create reports it.
    if (parsed === undefined) return undefined;
    const listed = isRecord(parsed) && Array.isArray(parsed["tables"]) ? parsed["tables"] : [];
    for (const table of listed)
      if (isRecord(table) && typeof table["name"] === "string")
        tables.set(
          table["name"],
          new Map(
            Object.entries(isRecord(table["columns"]) ? table["columns"] : {}).map(
              ([name, column]) => [
                name,
                isRecord(column) && typeof column["collation"] === "string",
              ],
            ),
          ),
        );
  }
  return tables;
}

/** A snapshot's JSON, or undefined when it does not parse. */
function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** What a table lacks: itself, some columns, or the exact comparison of some. */
function neededBy(
  table: string,
  missing: readonly string[] | undefined,
  inexact: readonly string[],
): string {
  if (missing === undefined) return `the table ${table}`;
  if (missing.length > 0) return columnsOf(table, missing);
  return `an exact comparison of ${columnsOf(table, inexact)}`;
}
