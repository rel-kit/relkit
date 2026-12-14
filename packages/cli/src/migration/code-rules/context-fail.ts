/**
 * Rule `context-fail` (design D11): a handler that returns or throws `new <listed error>(...)`, or
 * returns `fail(<listed error>, data)`, raises it with `context.fail("<name>", data)` instead, and its
 * definition lists the errors by name. A use the rule cannot follow stays, and the finding says where.
 */
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import {
  applied,
  applyTextEdits,
  findingAt,
  objectProperty,
  type TextEdit,
} from "../code-edits.js";
import type { CodeFinding, CodeRule, CodeRuleContext } from "../code-migration.types.js";
import { handlerSites, type HandlerSite } from "./handler-context.js";
import { nameOfBinding } from "./dependencies-by-name-names.js";
import { importRemovals } from "./service-name-lists.js";
import { relkitLocals } from "./rule-support.js";

const RULE = "context-fail";

export const contextFailRule: CodeRule = {
  id: RULE,
  summary: "Raise declared errors with context.fail instead of new <error>(...) or fail()",
  guide: "context-fail",
  appliesTo: (path) => /^src\/.*\.[cm]?[jt]sx?$/.test(path) && !/\.d\.[cm]?ts$/.test(path),
  apply: (file, context) => {
    if (!/\berrors\b/.test(file.text)) return { text: file.text, findings: [] };
    const source = parseCodeSource(file.path, file.text);
    const helpers = relkitLocals(source, "fail");
    const edits: TextEdit[] = [];
    const findings: CodeFinding[] = [];
    const within: ts.Node[] = [];
    const bindings = new Set<string>(helpers);
    for (const site of handlerSites(source)) {
      const planned = planSite(source, site, helpers, context);
      if (planned === undefined) continue;
      findings.push(
        ...planned.left.map(({ node, message }) => findingAt(source, node, RULE, message)),
      );
      if (planned.edits.length === 0) continue;
      edits.push(...planned.edits);
      within.push(...planned.within);
      for (const binding of planned.bindings) bindings.add(binding);
      findings.push(
        applied(
          findingAt(
            source,
            site.definition.call,
            RULE,
            `Raised the declared errors with context.fail and listed them by name: ${planned.names.join(", ")}.`,
          ),
        ),
      );
    }
    if (within.length > 0) edits.push(...importRemovals(source, bindings, within));
    return { text: applyTextEdits(file.text, edits), findings };
  },
};

/** What one definition gets: its edits, the nodes they replace, and what stays. */
interface SitePlan {
  readonly edits: readonly TextEdit[];
  readonly within: readonly ts.Node[];
  readonly bindings: readonly string[];
  readonly names: readonly string[];
  readonly left: readonly { readonly node: ts.Node; readonly message: string }[];
}

/** One raise of a listed error: the expression, the error's binding and the data arguments. */
interface Raise {
  readonly node: ts.Expression;
  readonly binding: string;
  readonly data: readonly ts.Expression[];
}

/**
 * Plans one definition: undefined when its `errors` is not a list of imports.
 * @param source - The file.
 * @param site - The definition and its handler.
 * @param helpers - Local names of RelKit's `fail` helper.
 * @param context - Rule context, to name the imported errors.
 * @returns The plan.
 */
function planSite(
  source: CodeSource,
  site: HandlerSite,
  helpers: ReadonlySet<string>,
  context: CodeRuleContext,
): SitePlan | undefined {
  const property = objectProperty(site.definition.options, "errors");
  if (property === undefined || !ts.isPropertyAssignment(property)) return undefined;
  const list = property.initializer;
  if (!ts.isArrayLiteralExpression(list)) return undefined;
  const listed = new Set(list.elements.filter(ts.isIdentifier).map((element) => element.text));
  if (listed.size === 0) return undefined;
  const { raises, left } = raisesIn(site.handler, listed, helpers);
  const stay = (node: ts.Node, message: string): SitePlan => ({
    edits: [],
    within: [],
    bindings: [],
    names: [],
    left: [...left, { node, message: `The errors stay. ${message}` }],
  });
  if (raises.length === 0) return { edits: [], within: [], bindings: [], names: [], left };
  const second = site.handler.parameters[1];
  if (second !== undefined && !ts.isIdentifier(second.name))
    return stay(second, "The handler's context is destructured; add `fail` to it by hand.");
  const names = new Map<string, string>();
  for (const element of list.elements) {
    if (ts.isStringLiteralLike(element)) continue;
    if (!ts.isIdentifier(element))
      return stay(element, "This entry is not an imported error the rule can name.");
    const named = nameOfBinding(source, element.text, context);
    if (!("name" in named)) return stay(element, named.reason);
    names.set(element.text, named.name);
  }
  const edits: TextEdit[] = list.elements.flatMap((element) =>
    ts.isIdentifier(element)
      ? [edit(source, element, JSON.stringify(names.get(element.text)))]
      : [],
  );
  for (const raise of raises) {
    const data =
      raise.data.length === 0
        ? ""
        : `, ${source.text.slice(raise.data[0]!.getStart(source), raise.data.at(-1)!.end)}`;
    const name = JSON.stringify(names.get(raise.binding));
    edits.push(edit(source, raise.node, `${site.context}.fail(${name}${data})`));
  }
  if (site.parameterEdit !== undefined) edits.push(site.parameterEdit);
  return {
    edits,
    within: [list, ...raises.map(({ node }) => node)],
    bindings: [...listed],
    names: [...new Set(names.values())],
    left,
  };
}

/**
 * The raises of listed errors in a handler: a `new` or `fail(...)` that is returned by the handler
 * itself or thrown. Any other use is left, with where it is.
 * @param handler - The handler function.
 * @param listed - Bindings the definition's `errors` lists.
 * @param helpers - Local names of the `fail` helper.
 * @returns The raises to rewrite and the uses that stay.
 */
function raisesIn(
  handler: ts.FunctionLikeDeclaration,
  listed: ReadonlySet<string>,
  helpers: ReadonlySet<string>,
): { readonly raises: readonly Raise[]; readonly left: SitePlan["left"] } {
  const raises: Raise[] = [];
  const left: { node: ts.Node; message: string }[] = [];
  const visit = (node: ts.Node): void => {
    const raise = raiseOf(node, listed, helpers);
    if (raise !== undefined) {
      if (follows(raise.node, handler)) raises.push(raise);
      else
        left.push({
          node,
          message:
            "This raise stays: it is not returned by the handler or thrown. Write `return context.fail(name, data)` by hand.",
        });
    } else if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      helpers.has(node.expression.text)
    )
      left.push({
        node,
        message:
          "This fail() call stays: its error is not one the definition lists by import. Write `return context.fail(name, data)` by hand.",
      });
    node.forEachChild(visit);
  };
  if (handler.body !== undefined) visit(handler.body);
  return { raises, left };
}

/** A `new <listed>(...)` or `fail(<listed>, ...)` expression. */
function raiseOf(
  node: ts.Node,
  listed: ReadonlySet<string>,
  helpers: ReadonlySet<string>,
): Raise | undefined {
  if (ts.isNewExpression(node) && ts.isIdentifier(node.expression))
    return listed.has(node.expression.text)
      ? { node, binding: node.expression.text, data: node.arguments ?? [] }
      : undefined;
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return undefined;
  const [error, ...data] = node.arguments;
  return helpers.has(node.expression.text) &&
    error !== undefined &&
    ts.isIdentifier(error) &&
    listed.has(error.text)
    ? { node, binding: error.text, data }
    : undefined;
}

/** Whether a raise is thrown, or returned by the handler itself rather than a nested function. */
function follows(node: ts.Expression, handler: ts.FunctionLikeDeclaration): boolean {
  if (ts.isThrowStatement(node.parent)) return true;
  if (!ts.isReturnStatement(node.parent)) return false;
  let scope: ts.Node = node.parent.parent;
  while (!ts.isFunctionLike(scope)) scope = scope.parent;
  return scope === handler;
}

function edit(source: CodeSource, node: ts.Node, text: string): TextEdit {
  return { start: node.getStart(source), end: node.end, text };
}
