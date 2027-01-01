/**
 * `RELKIT_SERVICE_EXPORT_FILE` (design D1, Labs), from syntax: a service's `export.ts` has exactly one
 * export, `export default exportService(<service>, { … })`, and the service it wraps is imported from
 * the folder's own `./service`. Its `props` and each of its `hooks` are imported from modules of their
 * own (`./props.js`, `./hooks/<word>.hook.js`): the generated registry types `context.props` and
 * `context.hooks` from those modules, and a value written in `export.ts` could only be typed through
 * the service, whose handlers read that context, in a cycle. `RELKIT_EXPORT_DEFAULT` does not apply to
 * this file, because its default export is not a descriptor.
 */
import { basename } from "node:path";
import type { Diagnostic } from "relkit/diagnostics";
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import { factoryName } from "../discovery/source-facts-syntax.js";
import { entryValue, importBinding } from "./export-service-syntax.js";
import { EXPORT_CODES, exportFinding, type ExportedServiceScope } from "./export-scope.js";

/** What a wrong `export.ts` is told to write. */
const SHAPE = "export default exportService(service, { … }), with no other export";

/**
 * Checks one exported service's `export.ts`.
 * @param service - The exported service.
 * @param projectRoot - Absolute project root.
 * @returns One error per problem; none for a well-formed file.
 */
export function exportFileFindings(
  service: ExportedServiceScope,
  projectRoot: string,
): readonly Diagnostic[] {
  const { source } = service.exportFile;
  const report = (node: ts.Node, message: string, suggestion: string): Diagnostic =>
    exportFinding(
      source,
      node,
      { code: EXPORT_CODES.file, severity: "error", message, suggestion },
      projectRoot,
    );
  const found: Diagnostic[] = [];
  let call: ts.CallExpression | undefined;
  for (const statement of source.statements) {
    if (ts.isExportAssignment(statement) && !statement.isExportEquals) {
      const value = unwrap(statement.expression);
      if (ts.isCallExpression(value) && factoryName(value.expression) === "exportService")
        call = value;
      else
        found.push(
          report(statement, "The default export of export.ts is not exportService(…).", SHAPE),
        );
    } else if (isOtherExport(statement))
      found.push(
        report(
          statement,
          "export.ts exports something besides its default export.",
          `Move it to another file: export.ts holds only ${SHAPE}.`,
        ),
      );
  }
  if (call === undefined) {
    if (found.length === 0)
      found.push(
        report(source, `export.ts of ${service.name} has no default export.`, `Write ${SHAPE}.`),
      );
    return found;
  }
  return [...found, ...callFindings(call, service, report)];
}

/** Whether a statement exports a name other than the default. */
function isOtherExport(statement: ts.Statement): boolean {
  if (ts.isExportDeclaration(statement)) return true;
  if (ts.isExportAssignment(statement)) return statement.isExportEquals === true;
  const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
  return modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) === true;
}

/** Checks the arguments of the `exportService` call. */
function callFindings(
  call: ts.CallExpression,
  service: ExportedServiceScope,
  report: (node: ts.Node, message: string, suggestion: string) => Diagnostic,
): readonly Diagnostic[] {
  const source = call.getSourceFile();
  const found: Diagnostic[] = [];
  const wrapped = call.arguments[0] === undefined ? undefined : unwrap(call.arguments[0]);
  const from =
    wrapped !== undefined && ts.isIdentifier(wrapped)
      ? importedFrom(source, wrapped.text)
      : undefined;
  if (from === undefined || !isModule(from, "./service"))
    found.push(
      report(
        wrapped ?? call,
        `exportService in ${basename(service.directory)}/export.ts does not wrap the folder's own service.`,
        `Import the service from ./service.js and pass it: exportService(${service.name}, { … }).`,
      ),
    );
  const options = call.arguments[1] === undefined ? undefined : unwrap(call.arguments[1]);
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return found;
  const props = field(options, "props");
  if (props !== undefined && !importedValue(source, props, (module) => isModule(module, "./props")))
    found.push(
      report(
        props,
        "The props of exportService are not imported from ./props.js.",
        "Declare them in props.ts as export const props = s.object({ … }) and import them.",
      ),
    );
  found.push(...hookEntryFindings(field(options, "hooks"), report));
  return found;
}

/** Each entry of `hooks` must be imported from `./hooks/<word>.hook.js`, inside an object. */
function hookEntryFindings(
  hooks: ts.Expression | undefined,
  report: (node: ts.Node, message: string, suggestion: string) => Diagnostic,
): readonly Diagnostic[] {
  if (hooks === undefined) return [];
  const object = unwrap(hooks);
  if (!ts.isObjectLiteralExpression(object))
    return [
      report(
        hooks,
        "The hooks of exportService are not an object of imported hooks.",
        "Write hooks: { getCustomer, … }, each imported from ./hooks/<word>.hook.js.",
      ),
    ];
  const source = hooks.getSourceFile();
  return object.properties.flatMap((entry) => {
    const value = entryValue(entry);
    const imported =
      value !== undefined &&
      importedValue(source, value, (module) =>
        /^\.\/hooks\/[^/]+\.hook(\.js|\.ts)?$/u.test(module),
      );
    return imported
      ? []
      : [
          report(
            entry,
            "A hook of exportService is not imported from ./hooks/<word>.hook.js.",
            "Declare each hook in hooks/<word>.hook.ts as export const <word> = exportService.hook({ … }) and import it.",
          ),
        ];
  });
}

/** Whether an expression is a name imported from a module the test accepts. */
function importedValue(
  source: ts.SourceFile,
  expression: ts.Expression,
  accepts: (module: string) => boolean,
): boolean {
  const value = unwrap(expression);
  if (!ts.isIdentifier(value)) return false;
  const module = importedFrom(source, value.text);
  return module !== undefined && accepts(module);
}

/** The module a local name is imported from, when it is a named or default import. */
function importedFrom(source: ts.SourceFile, local: string): string | undefined {
  return importBinding(source, local)?.module;
}

/** Whether a specifier names a module of the folder, with or without its extension. */
function isModule(specifier: string, base: string): boolean {
  return specifier === base || specifier === `${base}.js` || specifier === `${base}.ts`;
}
