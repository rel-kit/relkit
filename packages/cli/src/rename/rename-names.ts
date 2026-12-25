/**
 * The references by name a descriptor rename rewrites in one file (design D15): service list
 * entries, `dependencies` list entries of any definition (functions, tasks, middleware, raw routes,
 * route-map entries, channels), and the handle and handler context paths that name the target; and
 * the references design D8 and D10 added: route-map targets, a job's `task`, a tool's `target`, an
 * agent's `tools`, a rate limit's `store`, `http.transform`, an `errors` list, `context.fail`, and an
 * event function's `event`, and a user's choice for a notification. A string matches only when it is the whole current name.
 */
import { codeSyntax as ts, type CodeSource } from "../migration/code-parser.js";
import { replaceNode, walk, type TextEdit } from "../migration/code-edits.js";
import type { RenameKind, RenamePlan, RenameRequest } from "./rename.types.js";

/** The service list or map, and the handle namespace, of a kind that has one. */
const LIST_KEY: Readonly<Record<string, string>> = {
  function: "functions",
  event: "events",
  task: "tasks",
  job: "jobs",
};

/** The `dependencies` list, and the context namespace, of each kind a handler can name. */
const DEPENDENCY_KEY: Readonly<Record<string, string>> = {
  ...LIST_KEY,
  "event-function": "functions",
  cache: "cache",
  bucket: "buckets",
  channel: "channels",
  constants: "constants",
  prompt: "prompts",
  agent: "agents",
  email: "emails",
  pdf: "pdfs",
  notification: "notifications",
};

/** Properties whose string value names a descriptor of the kind. */
const PROPERTY_KEYS: Readonly<Record<string, ReadonlySet<string>>> = {
  function: new Set([
    "target",
    "targetName",
    ...["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
  ]),
  task: new Set(["task", "taskName"]),
  cache: new Set(["store"]),
  event: new Set(["event"]),
  notification: new Set(["notification"]),
};

/** Properties whose array entries name descriptors of the kind. */
const ARRAY_KEYS: Readonly<Record<string, string>> = { tool: "tools", error: "errors" };

/** Methods whose first argument names a descriptor of the kind: `http.transform`, `context.fail`. */
const CALL_MEMBER: Readonly<Record<string, string>> = { transform: "transform", error: "fail" };

/**
 * The edits of one file that rename references to the target.
 * @param source - The file.
 * @param file - Its project-relative path, for the preview.
 * @param request - The rename.
 * @param target - The descriptor being renamed.
 * @param word - Its new word.
 * @param note - Adds a preview line.
 * @returns The edits.
 */
export function names(
  source: CodeSource,
  file: string,
  request: RenameRequest,
  target: RenamePlan["target"],
  word: string,
  note: (file: string, source: CodeSource, node: ts.Node, text: string) => void,
): TextEdit[] {
  const edits: TextEdit[] = [];
  const dependency = DEPENDENCY_KEY[request.kind];
  walk(source, (node) => {
    if (ts.isStringLiteralLike(node) && node.text === request.from) {
      if (!namesTarget(node, request.kind)) return;
      edits.push(replaceNode(source, node, JSON.stringify(request.to)));
      note(file, source, node, `"${request.from}" becomes "${request.to}"`);
    } else if (
      dependency !== undefined &&
      ts.isPropertyAccessExpression(node) &&
      node.name.text === target.word &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === target.service &&
      ts.isPropertyAccessExpression(node.expression.expression) &&
      node.expression.expression.name.text === dependency
    ) {
      edits.push(replaceNode(source, node.name, word));
      note(
        file,
        source,
        node,
        `${dependency}.${target.service}.${target.word} becomes ${dependency}.${target.service}.${word}`,
      );
    }
  });
  return edits;
}

/**
 * The kinds a string names by where it is written, as the rename finds references: the editor
 * plugin tells a task's name from a job's with it.
 * @param node - A string in a parsed file.
 * @param kinds - The kinds to try.
 * @returns Each kind whose reference positions include the string.
 */
export function kindsNamedBy(
  node: ts.StringLiteralLike,
  kinds: readonly RenameKind[],
): readonly RenameKind[] {
  return kinds.filter((kind) => namesTarget(node, kind));
}

/**
 * Whether a string that spells the current name is a reference of the renamed kind.
 * @param node - The string.
 * @param kind - The renamed kind.
 * @returns True for a list entry, a named option or the first argument of a naming call.
 */
function namesTarget(node: ts.StringLiteralLike, kind: RenameKind): boolean {
  const parent = node.parent;
  const owner = ts.isArrayLiteralExpression(parent) ? parent.parent : undefined;
  const key = owner !== undefined && ts.isPropertyAssignment(owner) ? keyOf(owner) : undefined;
  if (key !== undefined) {
    if (key === LIST_KEY[kind] || key === ARRAY_KEYS[kind]) return true;
    if (key === DEPENDENCY_KEY[kind] && isDependencies(owner!.parent)) return true;
  }
  if (ts.isPropertyAssignment(parent) && parent.initializer === node) {
    const property = keyOf(parent);
    return property !== undefined && PROPERTY_KEYS[kind]?.has(property) === true;
  }
  if (kind === "notification" && isChoice(node)) return true;
  const member = CALL_MEMBER[kind];
  return (
    member !== undefined &&
    ts.isCallExpression(parent) &&
    parent.arguments[0] === node &&
    ts.isPropertyAccessExpression(parent.expression) &&
    parent.expression.name.text === member
  );
}

/** Whether a string is the notification of `set("<name>", "push", false)`, the hook's own order. */
function isChoice(node: ts.StringLiteralLike): boolean {
  const call = node.parent;
  if (!ts.isCallExpression(call) || call.arguments[0] !== node) return false;
  const channel = call.arguments[1];
  return (
    channel !== undefined &&
    ts.isStringLiteralLike(channel) &&
    (channel.text === "inbox" || channel.text === "push")
  );
}

/** The key of a property written as an identifier or a string. */
function keyOf(property: ts.PropertyAssignment): string | undefined {
  const name = property.name;
  return ts.isIdentifier(name) || ts.isStringLiteral(name) ? name.text : undefined;
}

/** Whether an object literal is the value of a `dependencies` property. */
function isDependencies(node: ts.Node): boolean {
  return (
    ts.isObjectLiteralExpression(node) &&
    ts.isPropertyAssignment(node.parent) &&
    ts.isIdentifier(node.parent.name) &&
    node.parent.name.text === "dependencies"
  );
}
