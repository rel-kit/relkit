/**
 * Names for rules `route-map` and `references-by-name` (design D8, D10), read from source alone: the
 * name of what an expression refers to when it is an imported descriptor (`getOrder`), a member of an
 * imported service (`orders.getOrder`), or a tool file written with `asTool({ id })`. Rules read the
 * project as it was before the run, so a tool file the same run rewrites is still read from its
 * `asTool` call.
 */
import { nameOfStoredId } from "relkit/contracts";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { literalText, objectProperty, propertyName } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { importModule, resolveSource } from "./descriptor-bindings.js";
import { descriptorExport } from "./named-exports-source.js";
import { nameOfBinding, type NameResult } from "./dependencies-by-name-names.js";

/**
 * The name of what an expression refers to.
 * @param source - The file holding the expression.
 * @param expression - An imported binding, or `<service>.<member>` on an imported service.
 * @param context - Rule context with every source.
 * @param list - The service list a member is read from, such as `functions`.
 * @returns Its name, or why the rule cannot name it.
 */
export function nameOfReference(
  source: CodeSource,
  expression: ts.Expression,
  context: CodeRuleContext,
  list = "functions",
): NameResult {
  const value = unwrap(expression);
  if (ts.isIdentifier(value)) return nameOfImport(source, value.text, context);
  if (ts.isPropertyAccessExpression(value) && ts.isIdentifier(value.expression))
    return serviceMemberName(source, value.expression.text, value.name.text, context, list);
  return { reason: `${value.getText(source)} is not an imported descriptor the rule can name.` };
}

/**
 * The name of an imported binding, also when its file exports `fn.asTool({ id })`.
 * @param source - The importing file.
 * @param binding - The local binding.
 * @param context - Rule context with every source.
 * @returns Its name, or why it has none.
 */
export function nameOfImport(
  source: CodeSource,
  binding: string,
  context: CodeRuleContext,
): NameResult {
  const named = nameOfBinding(source, binding, context);
  if ("name" in named) return named;
  const module = importModule(source, binding);
  const file = module === undefined ? undefined : resolveSource(context, source.fileName, module);
  const id = file === undefined ? undefined : asToolId(file, context);
  return id === undefined ? named : { name: nameOfStoredId(id) };
}

/**
 * The name of a member of an imported service, read from the service's lists or maps.
 * @param source - The importing file.
 * @param service - The service's local binding.
 * @param member - The member's key, or its word in a list service.
 * @param context - Rule context with every source.
 * @param list - The service list the member is in, such as `functions`.
 * @returns Its name, or why it has none.
 */
export function serviceMemberName(
  source: CodeSource,
  service: string,
  member: string,
  context: CodeRuleContext,
  list = "functions",
): NameResult {
  const module = importModule(source, service);
  const file = module === undefined ? undefined : resolveSource(context, source.fileName, module);
  const text = file === undefined ? undefined : context.sources.get(file);
  if (file === undefined || text === undefined)
    return { reason: `${service} is not imported from a file of this project.` };
  const serviceSource = parseCodeSource(file, text);
  const options = descriptorExport(serviceSource)?.call.arguments[0];
  const entries =
    options !== undefined && ts.isObjectLiteralExpression(options)
      ? objectProperty(options, list)
      : undefined;
  const value =
    entries !== undefined && ts.isPropertyAssignment(entries) ? entries.initializer : undefined;
  const missing = { reason: `The service in ${file} has no ${list} member ${member}.` };
  if (value !== undefined && ts.isArrayLiteralExpression(value)) {
    const name = value.elements
      .map((element) => literalText(element))
      .find((entry) => entry?.split(".").at(-1) === member);
    return name === undefined ? missing : { name };
  }
  if (value === undefined || !ts.isObjectLiteralExpression(value)) return missing;
  for (const property of value.properties) {
    if (property.name === undefined || propertyName(property.name) !== member) continue;
    if (ts.isShorthandPropertyAssignment(property))
      return nameOfImport(serviceSource, member, context);
    if (ts.isPropertyAssignment(property) && ts.isIdentifier(property.initializer))
      return nameOfImport(serviceSource, property.initializer.text, context);
    return { reason: `The member ${member} in ${file} is not an imported descriptor.` };
  }
  return missing;
}

/**
 * The stored ID of a tool file written as `export const x = fn.asTool({ id: "…" })`.
 * @param file - Project-relative path of the tool file.
 * @param context - Rule context with every source.
 * @returns The literal `id`, or undefined for any other file.
 */
function asToolId(file: string, context: CodeRuleContext): string | undefined {
  const text = context.sources.get(file);
  if (text === undefined || !text.includes("asTool")) return undefined;
  for (const statement of parseCodeSource(file, text).statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      const call = declaration.initializer;
      const options =
        call !== undefined && ts.isCallExpression(call) ? call.arguments[0] : undefined;
      if (
        call === undefined ||
        !ts.isCallExpression(call) ||
        !ts.isPropertyAccessExpression(call.expression) ||
        call.expression.name.text !== "asTool" ||
        options === undefined ||
        !ts.isObjectLiteralExpression(options)
      )
        continue;
      const id = objectProperty(options, "id");
      const value =
        id !== undefined && ts.isPropertyAssignment(id) ? literalText(id.initializer) : undefined;
      if (value?.includes(".") === true) return value;
    }
  }
  return undefined;
}

/** Strips parentheses, `as` and `satisfies` around an expression. */
export function unwrap(expression: ts.Expression): ts.Expression {
  let value = expression;
  while (
    ts.isParenthesizedExpression(value) ||
    ts.isAsExpression(value) ||
    ts.isSatisfiesExpression(value)
  )
    value = value.expression;
  return value;
}
