/**
 * Raw handlers in rule `route-map` (design D8, D9): a raw route's handler that reads members of an
 * imported service (`orders.exportOrders.trigger(input)`) declares them in `dependencies` and reads
 * them from its second argument instead (`relkit.jobs.orders.exportOrders.trigger(input)`). A list
 * service exposes no members, so this is what lets rule `service-name-lists` convert the service. A
 * handler the rule cannot follow keeps reading the member, with a finding; the route still moves.
 */
import { codeSyntax as ts, type CodeSource } from "../code-parser.js";
import { indentOf, replaceNode, walk, type TextEdit } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { importModule, resolveSource } from "./descriptor-bindings.js";
import { contextPath } from "./dependencies-by-name-names.js";
import { serviceMemberName } from "./reference-names.js";

/** The service lists a member is looked up in, in order; each is also the handle namespace. */
const LISTS = ["functions", "events", "tasks", "jobs"] as const;

/** What one raw handler gets: its edits, the member reads they replace, and what stays. */
export interface HandlerPlan {
  readonly edits: readonly TextEdit[];
  readonly replaced: readonly ts.Node[];
  readonly notes: readonly { readonly node: ts.Node; readonly message: string }[];
}

const NONE: HandlerPlan = { edits: [], replaced: [], notes: [] };

/**
 * Declares the service members a raw route's handler reads.
 * @param source - The route file.
 * @param options - The raw route's options.
 * @param context - Rule context, to name the members.
 * @returns The edits inside the options, or a note when the handler keeps reading the members.
 */
export function handlerDependencies(
  source: CodeSource,
  options: ts.ObjectLiteralExpression,
  context: CodeRuleContext,
): HandlerPlan {
  const property = options.properties.find(
    (entry) => entry.name !== undefined && entry.name.getText(source) === "handler",
  );
  const handler = property === undefined ? undefined : functionOf(property);
  if (property === undefined || handler?.body === undefined) return NONE;
  const reads = memberReads(source, handler, context);
  if (reads.length === 0) return NONE;
  const stay = (node: ts.Node, why: string): HandlerPlan => ({
    ...NONE,
    notes: [{ node, message: `The handler still reads ${reads[0]!.node.getText(source)}. ${why}` }],
  });
  const unnamed = reads.find((read) => read.name === undefined);
  if (unnamed !== undefined)
    return stay(unnamed.node, "The rule cannot name it; list it under dependencies by hand.");
  if (options.properties.some((entry) => entry.name?.getText(source) === "dependencies"))
    return stay(options, "The route declares dependencies already; add the member there by hand.");
  const parameter = clientParameter(source, handler);
  if ("reason" in parameter) return stay(handler, parameter.reason);
  const lists = new Map<string, string[]>();
  for (const { list, name } of reads) {
    const names = lists.get(list) ?? [];
    if (!names.includes(name!)) names.push(name!);
    lists.set(list, names);
  }
  const entries = LISTS.filter((list) => lists.has(list)).map(
    (list) =>
      `${list}: [${lists
        .get(list)!
        .map((name) => JSON.stringify(name))
        .join(", ")}]`,
  );
  const sameLine =
    source.getLineAndCharacterOfPosition(options.getStart(source)).line ===
    source.getLineAndCharacterOfPosition(property.getStart(source)).line;
  const start = property.getStart(source);
  const separator = sameLine ? " " : `\n${indentOf(source, property)}`;
  const edits: TextEdit[] = [
    { start, end: start, text: `dependencies: { ${entries.join(", ")} },${separator}` },
    ...parameter.edits,
    ...reads.map(({ node, list, name }) =>
      replaceNode(source, node, `${parameter.name}.${list}.${contextPath(name!)}`),
    ),
  ];
  return { edits, replaced: reads.map(({ node }) => node), notes: [] };
}

/** One read of `<service>.<member>` in a handler, named when the service lists the member. */
interface MemberRead {
  readonly node: ts.PropertyAccessExpression;
  readonly list: (typeof LISTS)[number];
  readonly name: string | undefined;
}

/** The reads of members of services imported from a `service.ts` file of the project. */
function memberReads(
  source: CodeSource,
  handler: ts.FunctionLikeDeclaration,
  context: CodeRuleContext,
): MemberRead[] {
  const reads: MemberRead[] = [];
  walk(handler.body!, (node) => {
    if (!ts.isPropertyAccessExpression(node) || !ts.isIdentifier(node.expression)) return;
    const module = importModule(source, node.expression.text);
    const file = module === undefined ? undefined : resolveSource(context, source.fileName, module);
    if (file === undefined || !file.endsWith("/service.ts")) return;
    for (const list of LISTS) {
      const named = serviceMemberName(source, node.expression.text, node.name.text, context, list);
      if ("name" in named) return void reads.push({ node, list, name: named.name });
    }
    reads.push({ node, list: "functions", name: undefined });
  });
  return reads;
}

/** The name of the handler's client argument, and the edits that add it when it is missing. */
function clientParameter(
  source: CodeSource,
  handler: ts.FunctionLikeDeclaration,
): { readonly name: string; readonly edits: TextEdit[] } | { readonly reason: string } {
  const [first, second] = handler.parameters;
  if (second !== undefined)
    return ts.isIdentifier(second.name)
      ? { name: second.name.text, edits: [] }
      : { reason: "Its second argument is destructured; add the clients to it by hand." };
  let taken = false;
  walk(handler, (node) => void (ts.isIdentifier(node) && node.text === "relkit" && (taken = true)));
  if (taken) return { reason: "It uses the name relkit already; add the clients by hand." };
  if (first === undefined) {
    const at = handler.parameters.pos;
    return { name: "relkit", edits: [{ start: at, end: at, text: "_request, relkit" }] };
  }
  // `request => …` has no parentheses to add the second argument inside.
  const bare = ts.isArrowFunction(handler) && source.text[first.getStart(source) - 1] !== "(";
  return {
    name: "relkit",
    edits: [
      bare
        ? replaceNode(source, first, `(${first.getText(source)}, relkit)`)
        : { start: first.end, end: first.end, text: ", relkit" },
    ],
  };
}

/** The function a `handler` property holds: an arrow, a function expression or a method. */
function functionOf(property: ts.ObjectLiteralElementLike): ts.FunctionLikeDeclaration | undefined {
  if (ts.isMethodDeclaration(property)) return property;
  if (!ts.isPropertyAssignment(property)) return undefined;
  const value = property.initializer;
  return ts.isArrowFunction(value) || ts.isFunctionExpression(value) ? value : undefined;
}
