/**
 * Runs the driver rule of exported services (design D4, Labs) after the graph is built: for each
 * service folder with an `export.ts`, the drivers `database.drivers` lists are compared with those
 * the service's entities allow. It reads one small file per service and runs only in normalization,
 * which a check cache hit skips.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../typescript-parser.js";
import { field, unwrap } from "./event-source-diagnostics-support.js";
import { exportOptions } from "./check-probes/export-service-syntax.js";
import { exportFileOf } from "./generate-manifest-exports.js";
import { driverWidenedFindings, inferExportRequirements } from "./export-requirements.js";
import type { NormalizationWork } from "./normalize-types.js";

/**
 * Reports `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED` for every exported service of the project.
 * @param work - Normalization state after the graph pass.
 * @returns The diagnostics; none without a graph, a project root or an `export.ts`.
 */
export function exportRequirementFindings(work: NormalizationWork): readonly Diagnostic[] {
  const root = work.input.projectRoot;
  const nodes = work.graph?.nodes;
  if (root === undefined || nodes === undefined) return [];
  const source = {
    nodes: nodes as unknown as readonly Readonly<Record<string, unknown>>[],
    descriptors: work.descriptors,
  };
  return nodes.flatMap((node) => {
    if (node.kind !== "service" || node.id.includes(".")) return [];
    const file = join(root, exportFileOf(node.source.file));
    if (!existsSync(file)) return [];
    const declared = declaredDrivers(file);
    if (declared === undefined) return [];
    const inferred = inferExportRequirements(source, node.id);
    return driverWidenedFindings(inferred, { service: node.id, ...declared, file }, root);
  });
}

/** The literal `database.drivers` list of an `export.ts`, with its line. */
function declaredDrivers(
  file: string,
):
  | { readonly drivers: readonly string[]; readonly line: number; readonly column: number }
  | undefined {
  const text = readFileSync(file, "utf8");
  if (!text.includes("drivers")) return undefined;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const options = exportOptions(source);
  const database = options === undefined ? undefined : field(options, "database");
  const object = database === undefined ? undefined : unwrap(database);
  if (object === undefined || !ts.isObjectLiteralExpression(object)) return undefined;
  const list = field(object, "drivers");
  const array = list === undefined ? undefined : unwrap(list);
  if (array === undefined || !ts.isArrayLiteralExpression(array)) return undefined;
  const drivers = array.elements.flatMap((element) =>
    ts.isStringLiteralLike(element) ? [element.text] : [],
  );
  const { line, character } = source.getLineAndCharacterOfPosition(array.getStart(source));
  return { drivers, line: line + 1, column: character + 1 };
}
