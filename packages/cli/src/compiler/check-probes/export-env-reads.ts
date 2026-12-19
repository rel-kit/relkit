/**
 * Reads the environment variables one file of an exported service uses (design D5, Labs). Each
 * handler form receives its context at its own position: the second parameter of a function, event
 * function, task, job, tool and an `onBefore`/`onAfter` hook, the third of middleware (`relkit`). From
 * that parameter, or a name it is destructured or aliased to, a read is named when it is
 * `context.env.X`, `context.env["X"]` or a destructured `{ X }` of `env`; a computed key, or `env`
 * or the context handed on whole, cannot be listed. This module only reads syntax; the rules that report what it
 * finds are in `export-env-checks.ts`.
 */
import ts from "../../typescript-parser.js";
import { unwrap } from "../event-source-diagnostics-support.js";
import { factoryName } from "../discovery/source-facts-syntax.js";

/** The position of the context parameter of each factory's handler, by factory name. */
export const CONTEXT_POSITION: Readonly<Record<string, number>> = Object.freeze({
  defineFunction: 1,
  defineEventFunction: 1,
  defineTask: 1,
  defineJob: 1,
  defineTool: 1,
  asTool: 1,
  defineMiddleware: 2,
});

/** The option names whose function receives a context, beside `handler`. */
const HOOK_OPTIONS: readonly string[] = ["onBefore", "onAfter"];

/** What one file reads from the environment. */
export interface EnvReads {
  /** Variables read by name, with the node of each read. */
  readonly named: readonly { readonly name: string; readonly node: ts.Node }[];
  /** Reads that cannot be resolved to a name: a computed key or `env` handed on. */
  readonly dynamic: readonly ts.Node[];
}

/** A name in scope that holds the context or its `env`. */
type Root = "context" | "env";

/**
 * Collects the environment reads of every handler in one file.
 * @param source - Parsed file of an exported service.
 * @returns Named and unresolvable reads, in source order.
 */
export function envReads(source: ts.SourceFile): EnvReads {
  const named: { name: string; node: ts.Node }[] = [];
  const dynamic: ts.Node[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      for (const fn of contextFunctions(node)) readHandler(fn.handler, fn.position, named, dynamic);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { named, dynamic };
}

/**
 * The functions a factory call passes a context to, with the position of the context.
 * @param call - A call that may be a factory such as `defineFunction`.
 * @returns Each handler and hook function with its context parameter's position; none for any other call.
 */
export function contextFunctions(
  call: ts.CallExpression,
): readonly { readonly handler: ts.SignatureDeclaration; readonly position: number }[] {
  const factory = factoryName(call.expression);
  const position = factory === undefined ? undefined : CONTEXT_POSITION[factory];
  if (position === undefined) return [];
  const found: { handler: ts.SignatureDeclaration; position: number }[] = [];
  for (const argument of call.arguments) {
    const value = unwrap(argument);
    if (isFunction(value)) found.push({ handler: value, position });
    if (!ts.isObjectLiteralExpression(value)) continue;
    for (const property of value.properties) {
      const name = property.name?.getText();
      if (name === undefined) continue;
      const fn = optionFunction(property);
      if (fn === undefined) continue;
      if (name === "handler") found.push({ handler: fn, position });
      else if (HOOK_OPTIONS.includes(name)) found.push({ handler: fn, position: 1 });
    }
  }
  return found;
}

/** The function an option holds, written as a method, an arrow or a function expression. */
function optionFunction(
  property: ts.ObjectLiteralElementLike,
): ts.SignatureDeclaration | undefined {
  if (ts.isMethodDeclaration(property)) return property;
  if (!ts.isPropertyAssignment(property)) return undefined;
  const value = unwrap(property.initializer);
  return isFunction(value) ? value : undefined;
}

/** Whether an expression is an arrow or a function expression. */
function isFunction(value: ts.Expression): value is ts.ArrowFunction | ts.FunctionExpression {
  return ts.isArrowFunction(value) || ts.isFunctionExpression(value);
}

/** Reads one handler's body through its context parameter. */
function readHandler(
  handler: ts.SignatureDeclaration,
  position: number,
  named: { name: string; node: ts.Node }[],
  dynamic: ts.Node[],
): void {
  const parameter = handler.parameters[position];
  if (parameter === undefined || !("body" in handler) || handler.body === undefined) return;
  const roots = new Map<string, Root>();
  bindRoots(parameter.name, "context", roots, named, dynamic);
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer !== undefined) {
      const root = rootOf(node.initializer, roots);
      if (root !== undefined) {
        bindRoots(node.name, root, roots, named, dynamic);
        return;
      }
    }
    if (ts.isIdentifier(node) && roots.has(node.text) && !isPropertyName(node))
      readFrom(node, roots.get(node.text)!, named, dynamic);
    ts.forEachChild(node, visit);
  };
  visit(handler.body);
}

/** What an initializer holds: the context, its `env`, or neither. */
function rootOf(initializer: ts.Expression, roots: ReadonlyMap<string, Root>): Root | undefined {
  const value = unwrap(initializer);
  if (ts.isIdentifier(value)) return roots.get(value.text);
  if (
    ts.isPropertyAccessExpression(value) &&
    value.name.text === "env" &&
    ts.isIdentifier(value.expression) &&
    roots.get(value.expression.text) === "context"
  )
    return "env";
  return undefined;
}

/** Binds a parameter or declaration name that holds a root, reading destructured variables. */
function bindRoots(
  name: ts.BindingName,
  root: Root,
  roots: Map<string, Root>,
  named: { name: string; node: ts.Node }[],
  dynamic: ts.Node[],
): void {
  if (ts.isIdentifier(name)) {
    roots.set(name.text, root);
    return;
  }
  if (!ts.isObjectBindingPattern(name)) return;
  for (const element of name.elements) {
    const key = element.propertyName?.getText() ?? element.name.getText();
    if (
      element.dotDotDotToken !== undefined ||
      (element.propertyName !== undefined && ts.isComputedPropertyName(element.propertyName))
    ) {
      if (root === "env") dynamic.push(element);
      continue;
    }
    if (root === "env") named.push({ name: key, node: element });
    else if (key === "env") bindRoots(element.name, "env", roots, named, dynamic);
  }
}

/** Classifies one use of a root name. */
function readFrom(
  node: ts.Identifier,
  root: Root,
  named: { name: string; node: ts.Node }[],
  dynamic: ts.Node[],
): void {
  let current: ts.Expression = node;
  let kind: Root | undefined = root;
  if (kind === "context") {
    const parent = current.parent;
    // The context handed to a helper whole may have its `env` read there, by any key.
    if (isHandedOn(parent, current)) {
      dynamic.push(current);
      return;
    }
    if (!isMemberOf(parent, current)) return;
    if (memberName(parent) !== "env") return;
    current = parent;
    kind = "env";
  }
  const parent = current.parent;
  if (!isMemberOf(parent, current)) {
    dynamic.push(current);
    return;
  }
  const name = memberName(parent);
  if (name === undefined) dynamic.push(parent);
  else named.push({ name, node: parent });
}

/** Whether an expression is passed to a call or spread into another value. */
function isHandedOn(parent: ts.Node, expression: ts.Expression): boolean {
  return (
    ((ts.isCallExpression(parent) || ts.isNewExpression(parent)) &&
      (parent.arguments ?? []).some((argument) => argument === expression)) ||
    ts.isSpreadElement(parent) ||
    ts.isSpreadAssignment(parent)
  );
}

/** Whether a node reads a member of an expression. */
function isMemberOf(
  parent: ts.Node,
  expression: ts.Expression,
): parent is ts.PropertyAccessExpression | ts.ElementAccessExpression {
  return (
    (ts.isPropertyAccessExpression(parent) || ts.isElementAccessExpression(parent)) &&
    parent.expression === expression
  );
}

/** The member a read names, when written as a name or a string. */
function memberName(
  access: ts.PropertyAccessExpression | ts.ElementAccessExpression,
): string | undefined {
  if (ts.isPropertyAccessExpression(access)) return access.name.text;
  const argument = unwrap(access.argumentExpression);
  return ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)
    ? argument.text
    : undefined;
}

/** Whether an identifier is the name of a property, not a reference. */
function isPropertyName(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBindingElement(parent) && parent.propertyName === node)
  );
}
