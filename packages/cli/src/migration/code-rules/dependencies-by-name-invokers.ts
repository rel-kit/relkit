/**
 * Missing test clients for rule `dependencies-by-name` (design D16). A map-form function called by
 * `invokeFunction` without `clients` ran its imported child functions inline. In the list form the
 * child is a name, so the call passes an invoker for each child under `clients`. A call the rule
 * cannot rewrite safely is listed with the client it needs.
 */
import { posix } from "node:path";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { objectProperty, propertyName, type TextEdit } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { importModule, resolveSource } from "./descriptor-bindings.js";
import { handlerSites } from "./handler-context.js";
import { planDefinition } from "./dependencies-by-name-plan.js";

/** A child descriptor the test now imports: local name and module specifier. */
export interface ChildImport {
  readonly binding: string;
  readonly module: string;
}

/** The rewrite of one call, or why the call is listed instead. */
export type MissingClients =
  | { readonly edit: TextEdit; readonly imports: readonly ChildImport[]; readonly names: string[] }
  | { readonly listed: string }
  | undefined;

/**
 * Resolves the file that defines an `invokeFunction` target: `createOrder` imported from its file,
 * or `orders.createOrder` read through the service that imports it.
 * @param source - The test file.
 * @param target - The call's first argument.
 * @param context - Rule context with every source.
 * @returns The defining file, if the rule can follow the import.
 */
export function targetFile(
  source: CodeSource,
  target: ts.Expression,
  context: CodeRuleContext,
): string | undefined {
  const fromImport = (from: CodeSource, binding: string) => {
    const module = importModule(from, binding);
    return module === undefined ? undefined : resolveSource(context, from.fileName, module);
  };
  if (ts.isIdentifier(target)) return fromImport(source, target.text);
  if (!ts.isPropertyAccessExpression(target) || !ts.isIdentifier(target.expression)) return;
  const service = fromImport(source, target.expression.text);
  const text = service === undefined ? undefined : context.sources.get(service);
  if (service === undefined || text === undefined) return undefined;
  return fromImport(parseCodeSource(service, text), target.name.text);
}

/**
 * Plans the `clients` a call without them needs once its target moves to lists.
 * @param source - The test file.
 * @param call - The `invokeFunction` call.
 * @param file - The file that defines its target.
 * @param context - Rule context with every source.
 * @returns The edit and imports, the reason it is listed, or undefined when nothing changes.
 */
export function missingClients(
  source: CodeSource,
  call: ts.CallExpression,
  file: string,
  context: CodeRuleContext,
): MissingClients {
  const text = context.sources.get(file);
  if (text === undefined) return undefined;
  const target = parseCodeSource(file, text);
  const [site, extra] = handlerSites(target);
  if (site === undefined || extra !== undefined) return undefined;
  const plan = planDefinition(target, site.definition.options, site.handler, context);
  if (plan === undefined || "blocked" in plan) return undefined;
  const children = [...plan.keyed].filter(([key]) => key.startsWith("functions."));
  if (children.length === 0) return undefined;
  const names = children.map(([, name]) => `functions.${name}`);
  const listed = (why: string) => ({
    listed: `Pass ${names.join(", ")} in this call's \`clients\`: ${why}`,
  });
  if (children.length !== plan.keyed.size || plan.summary.includes(";"))
    return listed("the function has other dependencies, so the rule leaves the call to you.");
  const callee = call.expression;
  if (!ts.isIdentifier(callee) || importModule(source, callee.text) !== "@relkit/testing")
    return listed("the rule only rewrites a call to `invokeFunction` from `@relkit/testing`.");
  const [, input, options] = call.arguments;
  if (input === undefined || (options !== undefined && !ts.isObjectLiteralExpression(options)))
    return listed("the rule cannot add them to this call.");
  const imports: ChildImport[] = [];
  const services = new Map<string, string[]>();
  for (const [key, name] of children) {
    const child = childImport(
      source,
      target,
      site.definition.options,
      key.slice("functions.".length),
      context,
    );
    if (typeof child === "string") return listed(child);
    if (child.module !== "") imports.push(child);
    const dot = name.indexOf(".");
    const [service, word] = dot < 0 ? ["", name] : [name.slice(0, dot), name.slice(dot + 1)];
    const value = `(input: FunctionInput<typeof ${child.binding}>) => ${callee.text}(${child.binding}, input)`;
    services.set(service, [...(services.get(service) ?? []), `${word}: ${value}`]);
  }
  const entries = [...services].map(([service, list]) =>
    service === "" ? list.join(", ") : `${service}: { ${list.join(", ")} }`,
  );
  const clients = `clients: { functions: { ${entries.join(", ")} } }`;
  const edit =
    options === undefined
      ? { start: input.getEnd(), end: input.getEnd(), text: `, { ${clients} }` }
      : options.properties.length === 0
        ? { start: options.getStart(source), end: options.getEnd(), text: `{ ${clients} }` }
        : {
            start: options.getStart(source) + 1,
            end: options.getStart(source) + 1,
            text: ` ${clients},`,
          };
  return { edit, imports, names };
}

/**
 * Finds how the test reaches the child descriptor a map entry held.
 * @returns The binding and the specifier to import it from (empty when the test has it), or why not.
 */
function childImport(
  test: CodeSource,
  target: CodeSource,
  options: ts.ObjectLiteralExpression,
  key: string,
  context: CodeRuleContext,
): ChildImport | string {
  const dependencies = objectProperty(options, "dependencies");
  const map =
    dependencies && ts.isPropertyAssignment(dependencies) ? dependencies.initializer : undefined;
  const functions =
    map && ts.isObjectLiteralExpression(map) ? objectProperty(map, "functions") : undefined;
  const entries =
    functions && ts.isPropertyAssignment(functions) ? functions.initializer : undefined;
  const entry =
    entries && ts.isObjectLiteralExpression(entries)
      ? entries.properties.find((property) => property.name && propertyName(property.name) === key)
      : undefined;
  let binding: string | undefined;
  if (entry !== undefined && ts.isShorthandPropertyAssignment(entry)) binding = entry.name.text;
  else if (
    entry !== undefined &&
    ts.isPropertyAssignment(entry) &&
    ts.isIdentifier(entry.initializer)
  )
    binding = entry.initializer.text;
  const module = binding === undefined ? undefined : importModule(target, binding);
  const file = module === undefined ? undefined : resolveSource(context, target.fileName, module);
  if (binding === undefined || module === undefined || file === undefined)
    return `the rule cannot tell where \`${key}\` comes from.`;
  const existing = importModule(test, binding);
  if (existing !== undefined && resolveSource(context, test.fileName, existing) === file)
    return { binding, module: "" };
  if (new RegExp(`(?<![\\w$])${binding.replaceAll("$", "\\$")}(?![\\w$])`).test(test.text))
    return `the test already uses the name \`${binding}\`.`;
  if (module.startsWith("@app/")) return { binding, module };
  const extension = /\.[cm]?js$/.exec(module)?.[0] ?? "";
  const relative = posix
    .relative(posix.dirname(test.fileName), file)
    .replace(/\.[cm]?[jt]sx?$/, "");
  return { binding, module: `${relative.startsWith(".") ? "" : "./"}${relative}${extension}` };
}

/**
 * Adds the child imports and `type FunctionInput` to a test, after its last import.
 * @param source - The test file.
 * @param imports - Child imports from every rewritten call.
 * @param rewrote - Whether any call was rewritten.
 * @returns The insertion edits.
 */
export function childImportEdits(
  source: CodeSource,
  imports: readonly ChildImport[],
  rewrote: boolean,
): TextEdit[] {
  if (!rewrote) return [];
  const edits: TextEdit[] = [];
  const testing = source.statements.find(
    (statement): statement is ts.ImportDeclaration =>
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === "@relkit/testing",
  );
  const named = testing?.importClause?.namedBindings;
  if (
    named !== undefined &&
    ts.isNamedImports(named) &&
    importModule(source, "FunctionInput") === undefined
  ) {
    const last = named.elements[named.elements.length - 1];
    if (last !== undefined)
      edits.push({ start: last.getEnd(), end: last.getEnd(), text: ", type FunctionInput" });
  }
  const unique = [...new Map(imports.map((child) => [child.binding, child])).values()];
  const lastImport = [...source.statements].reverse().find(ts.isImportDeclaration);
  if (unique.length > 0 && lastImport !== undefined)
    edits.push({
      start: lastImport.getEnd(),
      end: lastImport.getEnd(),
      text: unique.map((child) => `\nimport { ${child.binding} } from "${child.module}";`).join(""),
    });
  return edits;
}
