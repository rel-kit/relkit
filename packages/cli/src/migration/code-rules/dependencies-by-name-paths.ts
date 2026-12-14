/**
 * The context paths a handler reads, for rule `dependencies-by-name`: each `context.<kind>.<key>`
 * with the node of its key, whether it reads `context.database`, and what the rule cannot follow.
 */
import { codeSyntax as ts } from "../code-parser.js";
import { walk } from "../code-edits.js";

/** One `<kind>.<key>` read, with the key's node. */
export interface KeyUse {
  readonly kind: string;
  readonly key: string;
  readonly node: ts.Node;
}

/** What a handler reads from its context. */
export interface HandlerUses {
  readonly keys: readonly KeyUse[];
  readonly database: boolean;
  /** Reads the rule cannot rewrite, with where they are. */
  readonly problems: readonly { readonly node: ts.Node; readonly message: string }[];
}

/**
 * Reads the paths under the given kinds.
 * @param handler - The handler function.
 * @param kinds - Kinds whose keys the rule rewrites.
 * @returns The reads.
 */
export function handlerUses(
  handler: ts.FunctionLikeDeclaration,
  kinds: ReadonlySet<string>,
): HandlerUses {
  const keys: KeyUse[] = [];
  const problems: { node: ts.Node; message: string }[] = [];
  let database = false;
  const parameter = handler.parameters[1];
  const roots = new Map<string, readonly string[]>();
  if (parameter === undefined || handler.body === undefined) return { keys, database, problems };
  if (ts.isIdentifier(parameter.name)) roots.set(parameter.name.text, []);
  else if (ts.isObjectBindingPattern(parameter.name))
    for (const element of parameter.name.elements) {
      const key = element.propertyName?.getText() ?? element.name.getText();
      if (element.dotDotDotToken !== undefined || !ts.isIdentifier(element.name)) {
        if (element.dotDotDotToken !== undefined || kinds.has(key) || key === "database")
          problems.push({
            node: element,
            message: "This context destructuring cannot be rewritten.",
          });
      } else roots.set(element.name.text, [key]);
    }
  else problems.push({ node: parameter, message: "This context parameter cannot be rewritten." });
  walk(handler.body, (node) => {
    if (!ts.isIdentifier(node) || !roots.has(node.text) || isNameOnly(node)) return;
    const prefix = roots.get(node.text)!;
    const path = [...prefix];
    const nodes: ts.Node[] = [];
    let current: ts.Node = node;
    while (ts.isPropertyAccessExpression(current.parent) && current.parent.expression === current) {
      path.push(current.parent.name.text);
      nodes.push(current.parent.name);
      current = current.parent;
    }
    const kind = path[0];
    if (kind === undefined) {
      problems.push({ node, message: "The handler passes its whole context on." });
      return;
    }
    if (kind === "database") database = true;
    if (!kinds.has(kind)) return;
    const key = path[1];
    const keyNode = nodes[1 - prefix.length];
    if (key === undefined || keyNode === undefined)
      problems.push({
        node: current,
        message: `This ${kind} read is computed or passed on whole.`,
      });
    else keys.push({ kind, key, node: keyNode });
  });
  return { keys, database, problems };
}

/** Whether an identifier is a property name, not a reference. */
function isNameOnly(node: ts.Identifier): boolean {
  const parent = node.parent;
  return (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (ts.isPropertyAssignment(parent) && parent.name === node) ||
    (ts.isBindingElement(parent) && parent.propertyName === node) ||
    ts.isParameter(parent)
  );
}
