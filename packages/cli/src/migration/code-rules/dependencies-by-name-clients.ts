/**
 * Test clients for rule `dependencies-by-name` (design D16): an `invokeFunction` call whose target the
 * rule moves to lists passes its `clients` by kind, service and name instead of by local key. A call
 * the rule cannot follow keeps its clients, and the finding says why.
 */
import { posix } from "node:path";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { objectProperty, propertyName, replaceNode, walk, type TextEdit } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { handlerSites } from "./handler-context.js";
import { planDefinition } from "./dependencies-by-name-plan.js";
import {
  childImportEdits,
  missingClients,
  targetFile,
  type ChildImport,
} from "./dependencies-by-name-invokers.js";

/** Edits and the calls left as they are. */
export interface ClientEdits {
  readonly edits: readonly TextEdit[];
  /** `done` marks a finding that describes an edit made. */
  readonly findings: readonly {
    readonly node: ts.Node;
    readonly message: string;
    readonly done?: true;
  }[];
}

/**
 * Rewrites the `clients` of each `invokeFunction` call in a file.
 * @param source - The file.
 * @param context - Rule context with every source.
 * @returns The edits and findings.
 */
export function clientEdits(source: CodeSource, context: CodeRuleContext): ClientEdits {
  const edits: TextEdit[] = [];
  const findings: { node: ts.Node; message: string; done?: true }[] = [];
  const done = new Set<ts.Node>();
  const imports: ChildImport[] = [];
  let rewrote = false;
  walk(source, (node) => {
    if (!ts.isCallExpression(node) || calleeName(node.expression) !== "invokeFunction") return;
    const [target, , options] = node.arguments;
    const file = target === undefined ? undefined : targetFile(source, target, context);
    if (target === undefined || file === undefined) return;
    if (options === undefined || !hasClients(options)) {
      const missing = missingClients(source, node, file, context);
      if (missing === undefined) return;
      if ("listed" in missing) findings.push({ node, message: missing.listed });
      else {
        rewrote = true;
        edits.push(missing.edit);
        imports.push(...missing.imports);
        findings.push({
          node,
          message: `Passed ${missing.names.join(", ")} in \`clients\`; the map form ran it inline.`,
          done: true,
        });
      }
      return;
    }
    const clients = clientsObject(source, options);
    if (clients === undefined) return;
    if (done.has(clients)) return;
    done.add(clients);
    const keyed = targetKeys(file, target.getText(source), context);
    if (keyed === undefined) return;
    if (typeof keyed === "string") {
      findings.push({ node: clients, message: `The clients stay by local key: ${keyed}` });
      return;
    }
    const rewritten: TextEdit[] = [];
    for (const kind of clients.properties) {
      const kindName = kind.name === undefined ? undefined : propertyName(kind.name);
      const map = ts.isPropertyAssignment(kind) ? kind.initializer : undefined;
      if (kindName === undefined || map === undefined || !ts.isObjectLiteralExpression(map))
        continue;
      const services = new Map<string, string[]>();
      for (const entry of map.properties) {
        const key = entry.name === undefined ? undefined : propertyName(entry.name);
        const name = key === undefined ? undefined : keyed.get(`${kindName}.${key}`);
        const value = valueText(source, entry);
        if (name === undefined || value === undefined) {
          findings.push({
            node: entry,
            message: `The clients stay by local key: ${kindName}.${key ?? "?"} names no listed dependency.`,
          });
          return;
        }
        const dot = name.indexOf(".");
        const [service, word] = dot < 0 ? ["", name] : [name.slice(0, dot), name.slice(dot + 1)];
        const property = /^[A-Za-z_$][\w$]*$/.test(word) ? word : JSON.stringify(word);
        const text = property === value ? property : `${property}: ${value}`;
        services.set(service, [...(services.get(service) ?? []), text]);
      }
      const flat = services.get("") ?? [];
      const nested = [...services]
        .filter(([service]) => service !== "")
        .map(([service, entries]) => `${service}: { ${entries.join(", ")} }`);
      rewritten.push(replaceNode(source, map, `{ ${[...flat, ...nested].join(", ")} }`));
    }
    edits.push(...rewritten);
  });
  edits.push(...childImportEdits(source, imports, rewrote));
  return { edits, findings };
}

/** The map keys of the function a binding imports, by `<kind>.<key>`; a string says why not. */
function targetKeys(
  file: string,
  binding: string,
  context: CodeRuleContext,
): ReadonlyMap<string, string> | string | undefined {
  const text = context.sources.get(file);
  if (text === undefined) return undefined;
  const target = parseCodeSource(file, text);
  const plans = handlerSites(target).flatMap((site) => {
    const plan = planDefinition(target, site.definition.options, site.handler, context);
    return plan === undefined ? [] : [plan];
  });
  if (plans.length === 0) return undefined;
  const [plan] = plans;
  if (plans.length > 1) return `${posix.basename(file)} defines more than one function with maps.`;
  return "keyed" in plan! ? plan.keyed : `${binding} keeps its dependency maps.`;
}

/** The `clients` object of a call's options, written inline or as a local `const`. */
function clientsObject(
  source: CodeSource,
  options: ts.Expression | undefined,
): ts.ObjectLiteralExpression | undefined {
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return undefined;
  const property = objectProperty(options, "clients");
  let value: ts.Expression | undefined;
  if (property !== undefined && ts.isShorthandPropertyAssignment(property)) value = property.name;
  else if (property !== undefined && ts.isPropertyAssignment(property))
    value = property.initializer;
  if (value === undefined) return undefined;
  if (ts.isObjectLiteralExpression(value)) return value;
  if (!ts.isIdentifier(value)) return undefined;
  let found: ts.ObjectLiteralExpression | undefined;
  walk(source, (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === value.text &&
      node.initializer !== undefined &&
      ts.isObjectLiteralExpression(node.initializer) &&
      ts.isVariableDeclarationList(node.parent) &&
      (node.parent.flags & ts.NodeFlags.Const) !== 0
    )
      found = node.initializer;
  });
  return found;
}

/** Whether a call's options pass `clients`. */
function hasClients(options: ts.Expression): boolean {
  return !ts.isObjectLiteralExpression(options) || objectProperty(options, "clients") !== undefined;
}

/** The called name: `invokeFunction` or `testing.invokeFunction`. */
function calleeName(callee: ts.Expression): string | undefined {
  if (ts.isIdentifier(callee)) return callee.text;
  return ts.isPropertyAccessExpression(callee) ? callee.name.text : undefined;
}

/** The text of a client entry's value: `{ prices }` gives `prices`. */
function valueText(source: CodeSource, entry: ts.ObjectLiteralElementLike): string | undefined {
  if (ts.isShorthandPropertyAssignment(entry)) return entry.name.text;
  if (ts.isPropertyAssignment(entry)) return entry.initializer.getText(source);
  return undefined;
}
