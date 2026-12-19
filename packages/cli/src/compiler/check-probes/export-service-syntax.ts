/**
 * What the exported-service rules read from syntax: every name a service's descriptors list under
 * `dependencies`, with the descriptor that lists it, and the hooks `export.ts` declares, whether each
 * has a default (read from its `hooks/<word>.hook.ts`) and which have a `dev` implementation.
 */
import ts from "../../typescript-parser.js";
import { field, unwrap } from "../event-source-diagnostics-support.js";
import type { ExportedServiceScope, ExportScope } from "./export-scope.js";

/** One name a descriptor lists. */
export interface ListedEntry {
  readonly kind: string;
  readonly name: string;
  /** The exported name of the descriptor that lists it, or its file. */
  readonly owner: string;
  readonly source: ts.SourceFile;
  readonly node: ts.Node;
}

/**
 * Every name the service's files list under `dependencies`.
 * @param service - The service, or any folder of authored files.
 * @param only - A kind to keep, such as `hooks`; every kind when absent.
 * @returns The entries in source order.
 */
export function listedEntries(
  service: Pick<ExportedServiceScope, "files">,
  only?: string,
): readonly ListedEntry[] {
  const found: ListedEntry[] = [];
  for (const { source } of service.files) {
    const visit = (node: ts.Node): void => {
      if (ts.isPropertyAssignment(node) && propertyText(node.name) === "dependencies") {
        const lists = unwrap(node.initializer);
        if (ts.isObjectLiteralExpression(lists))
          for (const property of lists.properties) {
            if (!ts.isPropertyAssignment(property)) continue;
            const kind = propertyText(property.name);
            if (only !== undefined && kind !== only) continue;
            const list = unwrap(property.initializer);
            if (!ts.isArrayLiteralExpression(list)) continue;
            for (const element of list.elements)
              if (ts.isStringLiteral(element))
                found.push({
                  kind,
                  name: element.text,
                  owner: ownerOf(node),
                  source,
                  node: element,
                });
          }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/** The exported name of the declaration that holds a node, or its file's name. */
function ownerOf(node: ts.Node): string {
  for (let current: ts.Node | undefined = node; current !== undefined; current = current.parent)
    if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name))
      return current.name.text;
  return node.getSourceFile().fileName.split("/").pop() ?? "A descriptor";
}

/** A hook declared in `export.ts`. */
export interface DeclaredHook {
  readonly node: ts.Node;
  /** Whether its `exportService.hook` call has a `default`. */
  readonly defaulted: boolean;
}

/**
 * The hooks an exported service declares and its `dev` implementations.
 * @param service - The exported service.
 * @param scope - The project, for the hook files.
 * @returns Hooks by name, the names `dev.hooks` implements, and the `export.ts` source.
 */
export function declaredHooks(
  service: ExportedServiceScope,
  scope: ExportScope,
): {
  readonly hooks: ReadonlyMap<string, DeclaredHook>;
  readonly dev: ReadonlySet<string>;
  readonly source: ts.SourceFile;
} {
  const { source, imports } = service.exportFile;
  const options = exportOptions(source);
  const hooks = new Map<string, DeclaredHook>();
  const dev = new Set<string>();
  const hookMap = options === undefined ? undefined : field(options, "hooks");
  if (hookMap !== undefined && ts.isObjectLiteralExpression(unwrap(hookMap)))
    for (const entry of (unwrap(hookMap) as ts.ObjectLiteralExpression).properties) {
      if (entry.name === undefined) continue;
      const value = entryValue(entry);
      const local = value !== undefined && ts.isIdentifier(value) ? value.text : undefined;
      hooks.set(propertyText(entry.name), {
        node: entry,
        defaulted: local !== undefined && hasDefault(local, source, imports, scope),
      });
    }
  const devValues = options === undefined ? undefined : field(options, "dev");
  const devHooks =
    devValues !== undefined && ts.isObjectLiteralExpression(unwrap(devValues))
      ? field(unwrap(devValues) as ts.ObjectLiteralExpression, "hooks")
      : undefined;
  if (devHooks !== undefined && ts.isObjectLiteralExpression(unwrap(devHooks)))
    for (const entry of (unwrap(devHooks) as ts.ObjectLiteralExpression).properties)
      if (entry.name !== undefined) dev.add(propertyText(entry.name));
  return { hooks, dev, source };
}

/**
 * The options object of the default `exportService(…)` call.
 * @param source - An `export.ts`.
 * @returns The options literal, when it is written as one.
 */
export function exportOptions(source: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  for (const statement of source.statements) {
    if (!ts.isExportAssignment(statement)) continue;
    const call = unwrap(statement.expression);
    if (!ts.isCallExpression(call) || call.arguments[1] === undefined) continue;
    const options = unwrap(call.arguments[1]);
    if (ts.isObjectLiteralExpression(options)) return options;
  }
  return undefined;
}

/** Whether the hook a local name imports has a `default`; an unreadable hook counts as having one. */
function hasDefault(
  local: string,
  source: ts.SourceFile,
  imports: ReadonlyMap<string, string>,
  scope: ExportScope,
): boolean {
  const binding = importBinding(source, local);
  const file = binding === undefined ? undefined : imports.get(binding.module);
  const hookSource = file === undefined ? undefined : scope.authored.files.get(file)?.source;
  if (binding === undefined || hookSource === undefined) return true;
  const call = hookCall(hookSource, binding.imported);
  if (call === undefined) return true;
  const options = call.arguments[0] === undefined ? undefined : unwrap(call.arguments[0]);
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return true;
  return options.properties.some(
    (property) => property.name !== undefined && propertyText(property.name) === "default",
  );
}

/** The `exportService.hook(…)` call a hook file exports under a name, or as its default. */
function hookCall(source: ts.SourceFile, exported: string): ts.CallExpression | undefined {
  for (const statement of source.statements) {
    const value =
      exported === "default" && ts.isExportAssignment(statement)
        ? statement.expression
        : exportedInitializer(statement, exported);
    const expression = value === undefined ? undefined : unwrap(value);
    // `export default getCustomer` names a `const` declared above it.
    const call =
      expression !== undefined && ts.isIdentifier(expression)
        ? localInitializer(source, expression.text)
        : expression;
    if (call !== undefined && ts.isCallExpression(call)) return call;
  }
  // `export { getCustomer }` exports a `const` declared without `export`.
  const listed = exported === "default" ? undefined : localInitializer(source, exported);
  return listed !== undefined && ts.isCallExpression(listed) ? listed : undefined;
}

/** The unwrapped initializer of a top-level `const` with a name. */
function localInitializer(source: ts.SourceFile, name: string): ts.Expression | undefined {
  for (const statement of source.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const initializer = statement.declarationList.declarations.find(
      (declaration) => ts.isIdentifier(declaration.name) && declaration.name.text === name,
    )?.initializer;
    if (initializer !== undefined) return unwrap(initializer);
  }
  return undefined;
}

/** The initializer of an exported `const` with a name. */
function exportedInitializer(statement: ts.Statement, name: string): ts.Expression | undefined {
  if (!ts.isVariableStatement(statement)) return undefined;
  const exported = statement.modifiers?.some(
    (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
  );
  if (exported !== true) return undefined;
  return statement.declarationList.declarations.find(
    (declaration) => ts.isIdentifier(declaration.name) && declaration.name.text === name,
  )?.initializer;
}

/**
 * The module a local name is imported from and the name it has there (`default` for a default
 * import); type-only imports do not count.
 * @param source - The importing file.
 * @param local - The local name.
 * @returns The import, when the name is a named or default value import.
 */
export function importBinding(
  source: ts.SourceFile,
  local: string,
): { readonly module: string; readonly imported: string } | undefined {
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const clause = statement.importClause;
    if (clause === undefined || clause.isTypeOnly) continue;
    const module = statement.moduleSpecifier.text;
    if (clause.name?.text === local) return { module, imported: "default" };
    const bindings = clause.namedBindings;
    const element =
      bindings !== undefined && ts.isNamedImports(bindings)
        ? bindings.elements.find((candidate) => candidate.name.text === local)
        : undefined;
    if (element !== undefined && !element.isTypeOnly)
      return { module, imported: (element.propertyName ?? element.name).text };
  }
  return undefined;
}

/**
 * A property name as text, without the quotes of a string name.
 * @param name - The name node.
 * @returns Its text.
 */
export function propertyText(name: ts.PropertyName): string {
  return ts.isStringLiteral(name) || ts.isIdentifier(name) ? name.text : name.getText();
}

/**
 * The value an object literal entry gives: the name of a shorthand entry, the unwrapped initializer of
 * an assignment, and nothing for a method or a spread.
 * @param entry - One entry of an object literal.
 * @returns Its value expression, when it has one.
 */
export function entryValue(entry: ts.ObjectLiteralElementLike): ts.Expression | undefined {
  if (ts.isShorthandPropertyAssignment(entry)) return entry.name;
  if (ts.isPropertyAssignment(entry)) return unwrap(entry.initializer);
  return undefined;
}
