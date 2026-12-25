/**
 * Finds, from source text alone, the descriptor a file exports for rule `named-exports`: its
 * factory, its call, and whether it is the default export or a named one.
 */
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import { literalText, walk } from "../code-edits.js";
import { isRelkitModule } from "./rule-support.js";

/** Kinds whose ID the compiler derives from the export when no `id` is written. */
export const DERIVED: Readonly<Record<string, string>> = {
  defineFunction: "function",
  defineEventFunction: "function",
  defineConstants: "constants",
  definePrompt: "prompt",
  defineTool: "tool",
  defineAgent: "agent",
  defineMiddleware: "middleware",
  defineTransform: "transform",
};

/**
 * Where a factory takes its options: a prompt and constants take them after their value.
 * @param factory - The factory's imported name.
 * @returns The index of the options argument.
 */
export const optionsIndex = (factory: string): number =>
  factory === "definePrompt" || factory === "defineConstants" ? 1 : 0;

/** Factories whose descriptor takes its word from its file or `id`, by the kind they define. */
export const WORD_NAMED: Readonly<Record<string, string>> = {
  defineTask: "task",
  defineJob: "job",
  defineEvent: "event",
  defineCache: "cache",
  defineBucket: "bucket",
  defineChannel: "channel",
  defineError: "error",
  defineEmail: "email",
  definePdf: "pdf",
  defineNotification: "notification",
};

/** Other descriptor factories; services are matched by name. */
const OTHERS = new Set([
  ...Object.keys(WORD_NAMED),
  "defineServiceRoutes",
  "defineEnv",
  "defineGraph",
  "defineDatabase",
]);

/** A descriptor's export, found in its file. */
export interface DescriptorExport {
  /** `default`, or the name it is exported under. */
  readonly from: string;
  /** The local binding, when the descriptor is declared as `const`. */
  readonly binding?: string;
  readonly factory: string;
  readonly call: ts.CallExpression;
  readonly statement: ts.Statement;
}

/** Whether a module is RelKit's, an integration package included. */
const isRelkitPackage = (module: string) => isRelkitModule(module) || module.startsWith("@relkit/");

/**
 * Whether a factory defines a service, so the file's word is its folder.
 * @param factory - The factory's imported name.
 * @returns True for `defineService`, its variants and `defineDatabase`.
 */
export const isServiceFactory = (factory: string): boolean =>
  /^define\w*Service$/.test(factory) || factory === "defineDatabase";

/**
 * Finds the one descriptor a file exports by default, or by name when it has no default export.
 * @param source - Parsed file.
 * @returns The export, or undefined when the file exports no RelKit descriptor.
 */
export function descriptorExport(source: CodeSource): DescriptorExport | undefined {
  const factories = new Map<string, string>();
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !isRelkitPackage(literalText(statement.moduleSpecifier) ?? "")
    )
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings !== undefined && ts.isNamedImports(bindings))
      for (const element of bindings.elements) {
        const name = (element.propertyName ?? element.name).text;
        if (name in DERIVED || OTHERS.has(name) || /^define\w*Service$/.test(name))
          factories.set(element.name.text, name);
      }
  }
  const callOf = (node: ts.Expression | undefined) => {
    let expression = node;
    while (
      expression !== undefined &&
      (ts.isParenthesizedExpression(expression) ||
        ts.isSatisfiesExpression(expression) ||
        ts.isAsExpression(expression))
    )
      expression = expression.expression;
    if (expression === undefined || !ts.isCallExpression(expression)) return undefined;
    const callee = expression.expression;
    // `fn.asTool({ … })` makes a tool from a function.
    let factory: string | undefined;
    if (ts.isIdentifier(callee)) factory = factories.get(callee.text);
    else if (ts.isPropertyAccessExpression(callee) && callee.name.text === "asTool")
      factory = "asTool";
    return factory === undefined ? undefined : { call: expression, factory };
  };
  const consts = new Map<
    string,
    { statement: ts.VariableStatement; exported: boolean; call: ts.CallExpression; factory: string }
  >();
  for (const statement of source.statements)
    if (ts.isVariableStatement(statement) && statement.declarationList.declarations.length === 1) {
      const declaration = statement.declarationList.declarations[0]!;
      const found = callOf(declaration.initializer);
      if (ts.isIdentifier(declaration.name) && found !== undefined)
        consts.set(declaration.name.text, {
          statement,
          exported:
            statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword) === true,
          ...found,
        });
    }
  for (const statement of source.statements) {
    if (!ts.isExportAssignment(statement) || statement.isExportEquals === true) continue;
    if (ts.isIdentifier(statement.expression)) {
      const local = consts.get(statement.expression.text);
      return local === undefined
        ? undefined
        : {
            from: "default",
            binding: statement.expression.text,
            factory: local.factory,
            call: local.call,
            statement,
          };
    }
    const found = callOf(statement.expression);
    return found === undefined ? undefined : { from: "default", ...found, statement };
  }
  const named = [...consts].filter(([, local]) => local.exported);
  if (named.length !== 1) return undefined;
  const [binding, local] = named[0]!;
  return {
    from: binding,
    binding,
    factory: local.factory,
    call: local.call,
    statement: local.statement,
  };
}

/**
 * The module an import binding of a name comes from.
 * @param source - Parsed file.
 * @param name - The local name.
 * @returns The module specifier, or undefined when no import binds the name.
 */
export function importedFrom(source: CodeSource, name: string): string | undefined {
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const clause = statement.importClause;
    const named =
      clause?.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings)
        ? clause.namedBindings.elements
        : [];
    if (clause?.name?.text === name || named.some((element) => element.name.text === name))
      return statement.moduleSpecifier.text;
  }
  return undefined;
}

/**
 * Whether a file declares a top-level or nested binding with a name.
 * @param source - Parsed file.
 * @param name - The name.
 * @returns True when a declaration or import binds it.
 */
export function declares(source: CodeSource, name: string): boolean {
  let found = false;
  walk(source, (node) => {
    if (
      (ts.isVariableDeclaration(node) ||
        ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isParameter(node) ||
        ts.isImportSpecifier(node) ||
        ts.isImportClause(node)) &&
      node.name !== undefined &&
      ts.isIdentifier(node.name) &&
      node.name.text === name
    )
      found = true;
  });
  return found;
}

/** The kind segment of a module, as in `./get-order.function.js`, capitalized; else `Import`. */
const kindOf = (module: string) => {
  const parts = module.split("/").at(-1)?.split(".") ?? [];
  const kind = parts.length > 2 ? parts.at(-2)! : "";
  return /^[a-z]+$/.test(kind) ? `${kind.charAt(0).toUpperCase()}${kind.slice(1)}` : "Import";
};

/**
 * The name an import holding a descriptor's word is renamed to, so the export can take the word.
 * @param source - Parsed descriptor file.
 * @param word - The export's word, declared in the file.
 * @returns The alias, or undefined when the word is declared otherwise or the alias is taken too.
 */
export function wordAlias(source: CodeSource, word: string): string | undefined {
  const module = importedFrom(source, word);
  const alias = word === "env" ? "envVar" : `${word}${kindOf(module ?? "")}`;
  return module === undefined || declares(source, alias) ? undefined : alias;
}
