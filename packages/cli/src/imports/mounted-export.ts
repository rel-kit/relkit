/**
 * Which export an `importService` call mounts (Labs), read from the source of its `service.ts`: the
 * module and the name behind the call's first argument, whether that is a named import, a default
 * one or a member of a namespace.
 */
import ts from "../typescript-parser.js";

/**
 * The export a call mounts, where it comes from.
 */
export interface MountedExport {
  /** The module it is imported from, such as `@acme/moyasar`. */
  readonly packageName: string;
  /** Its name there; `default` for a default import. */
  readonly exportName: string;
}

/**
 * Finds the `importService` call of a module.
 * @param file - The parsed `service.ts`.
 * @returns The first such call; undefined without one.
 */
export function importCallOf(file: ts.SourceFile): ts.CallExpression | undefined {
  let call: ts.CallExpression | undefined;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && node.expression.getText(file) === "importService")
      call ??= node;
    ts.forEachChild(node, visit);
  };
  visit(file);
  return call;
}

/**
 * Finds the export an `importService` call mounts.
 * @param file - The parsed `service.ts`.
 * @param call - The call.
 * @returns The module and name; undefined when the argument is no binding of an import.
 */
export function mountedExportOf(
  file: ts.SourceFile,
  call: ts.CallExpression,
): MountedExport | undefined {
  const argument = call.arguments[0];
  if (argument === undefined) return undefined;
  const member = ts.isPropertyAccessExpression(argument) ? argument.name.text : undefined;
  const binding = ts.isPropertyAccessExpression(argument) ? argument.expression : argument;
  if (!ts.isIdentifier(binding)) return undefined;
  for (const { importClause, moduleSpecifier } of file.statements.filter(ts.isImportDeclaration)) {
    if (!ts.isStringLiteral(moduleSpecifier)) continue;
    const exportName = exportNamed(importClause, binding.text, member);
    if (exportName !== undefined) return { packageName: moduleSpecifier.text, exportName };
  }
  return undefined;
}

/** The export a local name, or a member of a namespace under that name, stands for. */
function exportNamed(
  clause: ts.ImportClause | undefined,
  local: string,
  member: string | undefined,
): string | undefined {
  const bindings = clause?.namedBindings;
  if (member !== undefined)
    return bindings !== undefined && ts.isNamespaceImport(bindings) && bindings.name.text === local
      ? member
      : undefined;
  if (clause?.name?.text === local) return "default";
  if (bindings === undefined || !ts.isNamedImports(bindings)) return undefined;
  const element = bindings.elements.find((item) => item.name.text === local);
  return element === undefined ? undefined : (element.propertyName ?? element.name).text;
}

/**
 * Reads the export a `service.ts` mounts without loading the module.
 * @param text - The module's text.
 * @returns The module and name; undefined when the text does not show them.
 */
export function readMountedExport(text: string): MountedExport | undefined {
  const file = ts.createSourceFile("service.ts", text, ts.ScriptTarget.Latest, true);
  const call = importCallOf(file);
  return call === undefined ? undefined : mountedExportOf(file, call);
}
