/**
 * The entity rule of an exported service (design D13, Labs), read from syntax: an entity in the
 * service's `entities/` folder may relate only to another entity of that folder, because the
 * importing application has a prefixed copy of those entities and nothing else of the package.
 */
import type { Diagnostic } from "relkit/diagnostics";
import { dirname, resolve } from "node:path";
import ts from "../../typescript-parser.js";
import {
  EXPORT_CODES,
  exportFinding,
  projectPath,
  type ExportedServiceScope,
  type ExportScope,
} from "./export-scope.js";

/** The field builder's relation methods. */
const RELATIONS = new Set(["belongsTo", "hasMany"]);

/**
 * Relations from an entity of the service's `entities/` folder to an entity imported from elsewhere.
 * @param service - One exported service.
 * @param scope - The project's exported services.
 * @returns One error per such relation.
 */
export function entityRelationFindings(
  service: ExportedServiceScope,
  scope: ExportScope,
): readonly Diagnostic[] {
  const folder = `${service.directory}/entities/`;
  const found: Diagnostic[] = [];
  for (const { source, imports } of service.files) {
    if (!source.fileName.replaceAll("\\", "/").startsWith(folder)) continue;
    const origins = importOrigins(source, imports);
    const visit = (node: ts.Node): void => {
      const target = relationTarget(node);
      const origin = target === undefined ? undefined : origins.get(target.text);
      if (target !== undefined && origin !== undefined && !origin.startsWith(folder))
        found.push(
          exportFinding(
            source,
            target,
            {
              code: EXPORT_CODES.entityRelation,
              severity: "error",
              message: `${projectPath(scope, source.fileName)} relates to ${target.text} from ${projectPath(scope, origin)}, outside the entities of the exported service ${service.name}.`,
              suggestion: `Relate only to entities in ${projectPath(scope, service.directory)}/entities/, or move ${target.text} there.`,
            },
            scope.projectRoot,
          ),
        );
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/** The identifier a relation call names, such as `Order` in `t.belongsTo(Order)`. */
function relationTarget(node: ts.Node): ts.Identifier | undefined {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression))
    return undefined;
  if (!RELATIONS.has(node.expression.name.text)) return undefined;
  const first = node.arguments[0];
  return first !== undefined && ts.isIdentifier(first) ? first : undefined;
}

/**
 * Each imported binding of a file with the absolute file it comes from.
 * @param source - The file.
 * @param imports - Its resolved module specifiers.
 * @returns The absolute file of each named import, with forward slashes.
 */
export function importOrigins(
  source: ts.SourceFile,
  imports: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
  const origins = new Map<string, string>();
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const specifier = statement.moduleSpecifier.text;
    const file =
      imports.get(specifier) ??
      (specifier.startsWith(".") ? resolve(dirname(source.fileName), specifier) : undefined);
    const bindings = statement.importClause?.namedBindings;
    if (file === undefined || bindings === undefined || !ts.isNamedImports(bindings)) continue;
    for (const element of bindings.elements)
      origins.set(element.name.text, file.replaceAll("\\", "/"));
  }
  return origins;
}
