/**
 * Plans rule `service-name-lists` (design D7) from source text alone: for each service with member
 * maps, the list each map becomes, the `id` each member file needs so that its name is right and a
 * durable stored ID stays the same, the stored IDs that change in spelling, and the handle paths
 * whose member key differs from the word.
 */
import { posix } from "node:path";
import { camelCaseSegment, descriptorWord, nameOfStoredId } from "relkit/contracts";
import { encodeMemberId, encodeSourceId } from "../../compiler/discovery/source-id.js";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { literalText, objectProperty, propertyName } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import type { SourceFactoryKind } from "../../compiler/discovery/source-facts.types.js";
import { resolveSource } from "./descriptor-bindings.js";
import { nameFormServiceFor } from "./name-form-source.js";
import { DERIVED, descriptorExport } from "./named-exports-source.js";
import { memberUse } from "./service-name-lists-uses.js";
import { folderIds } from "./service-name-lists-folder.js";

/** Each map key and the kind it holds. */
export const MAPS = { functions: "function", events: "event", tasks: "task", jobs: "job" } as const;
type MapKey = keyof typeof MAPS;

/** One map entry as it becomes a list entry. */
export interface ListedMember {
  readonly key: string;
  readonly binding: string;
  readonly name: string;
  readonly file: string;
}

/** What the rule does to one service. */
export interface ServiceListPlan {
  readonly path: string;
  readonly service: string;
  readonly lists: Readonly<Partial<Record<MapKey, readonly ListedMember[]>>>;
  /** Stored IDs that change in spelling: `[before, after]`. */
  readonly moves: readonly (readonly [string, string])[];
  /** Why the service keeps its maps. */
  readonly blocked?: string;
}

/** The plan of a project: services by path, member ids to write, and handle paths to rewrite. */
export interface ServiceListsPlan {
  readonly services: ReadonlyMap<string, ServiceListPlan>;
  /** The `id` to write into a member file. */
  readonly ids: ReadonlyMap<string, string>;
  /** `<map>.<service>.<key>` to the word that replaces the key. */
  readonly paths: ReadonlyMap<string, string>;
}

const plans = new WeakMap<ReadonlyMap<string, string>, ServiceListsPlan>();

/**
 * The plan for a project, computed once per set of sources.
 * @param context - Rule context with every source.
 * @returns The plan; services without member maps are absent.
 */
export function serviceListsPlan(context: CodeRuleContext): ServiceListsPlan {
  const cached = plans.get(context.sources);
  if (cached !== undefined) return cached;
  const services = new Map<string, ServiceListPlan>();
  const ids = new Map<string, string>();
  const paths = new Map<string, string>();
  for (const [path, text] of context.sources) {
    if (!/^src\/(?:.*\/)?service\.ts$/.test(path) || !/\bdefineService\s*\(/.test(text)) continue;
    const plan = planService(path, parseCodeSource(path, text), context, ids);
    if (plan === undefined) continue;
    services.set(path, plan);
    if (plan.blocked !== undefined) continue;
    for (const [map, members] of Object.entries(plan.lists))
      for (const member of members ?? []) {
        const word = member.name.slice(member.name.lastIndexOf(".") + 1);
        if (word !== member.key) paths.set(`${map}.${plan.service}.${member.key}`, word);
      }
  }
  const plan = { services, ids, paths };
  plans.set(context.sources, plan);
  return plan;
}

/**
 * The service a file belongs to when that service is or becomes the name form.
 * @param path - Project-relative path.
 * @param context - Rule context with every source.
 * @returns The service's word, or undefined.
 */
export function nameFormOrListedServiceFor(
  path: string,
  context: CodeRuleContext,
): string | undefined {
  const current = nameFormServiceFor(path, context.sources);
  if (current !== undefined) return current;
  for (const plan of serviceListsPlan(context).services.values())
    if (plan.blocked === undefined && path.startsWith(posix.dirname(plan.path) + "/"))
      return plan.service;
  return undefined;
}

/** Plans one service file; undefined when it has no member maps. */
function planService(
  path: string,
  source: CodeSource,
  context: CodeRuleContext,
  ids: Map<string, string>,
): ServiceListPlan | undefined {
  const folder = posix.basename(posix.dirname(path));
  const service = camelCaseSegment(folder);
  const found = descriptorExport(source);
  const options = found?.call.arguments[0];
  if (found?.factory !== "defineService" || options === undefined) return undefined;
  if (!ts.isObjectLiteralExpression(options)) return undefined;
  const maps = (Object.keys(MAPS) as MapKey[]).flatMap((key) => {
    const property = objectProperty(options, key);
    return property !== undefined &&
      ts.isPropertyAssignment(property) &&
      ts.isObjectLiteralExpression(property.initializer)
      ? [[key, property.initializer] as const]
      : [];
  });
  if (maps.length === 0) return undefined;
  const blocked = (reason: string): ServiceListPlan => ({
    path,
    service,
    lists: {},
    moves: [],
    blocked: reason,
  });
  const keys = maps.flatMap(([, map]) =>
    map.properties.flatMap((entry) =>
      entry.name === undefined ? [] : [propertyName(entry.name) ?? ""],
    ),
  );
  const use = memberUse(path, keys, context);
  if (use !== undefined) return blocked(use);
  const lists: Partial<Record<MapKey, ListedMember[]>> = {};
  const moves: (readonly [string, string])[] = [];
  const memberIds = new Map<string, string>();
  for (const [key, map] of maps) {
    const members: ListedMember[] = [];
    for (const entry of map.properties) {
      let name: string | undefined;
      if (ts.isShorthandPropertyAssignment(entry)) name = entry.name.text;
      else if (ts.isPropertyAssignment(entry) && ts.isIdentifier(entry.initializer))
        name = entry.initializer.text;
      const memberKey = entry.name === undefined ? undefined : propertyName(entry.name);
      if (name === undefined || memberKey === undefined)
        return blocked(`A ${key} entry is not a key and a binding, so it cannot become a name.`);
      const member = planMember(source, path, folder, service, MAPS[key], memberKey, name, context);
      if (typeof member === "string") return blocked(member);
      if (member.id !== undefined) memberIds.set(member.file, member.id);
      if (member.move !== undefined) moves.push(member.move);
      members.push({ key: memberKey, binding: name, name: member.name, file: member.file });
    }
    lists[key] = members;
  }
  const files = new Set(Object.values(lists).flatMap((entries) => entries.map(({ file }) => file)));
  const others = folderIds(path, service, files, context);
  if (typeof others === "string") return blocked(others);
  for (const [file, id] of [...memberIds, ...others]) ids.set(file, id);
  return { path, service, lists, moves };
}

/** Where one member's file is, its name, and the `id` it needs; a string says why it cannot move. */
function planMember(
  source: CodeSource,
  path: string,
  folder: string,
  service: string,
  kind: string,
  key: string,
  binding: string,
  context: CodeRuleContext,
): string | { file: string; name: string; id?: string; move?: readonly [string, string] } {
  const imported = importOf(source, binding);
  const file = imported === undefined ? undefined : resolveSource(context, path, imported.module);
  const text = file === undefined ? undefined : context.sources.get(file);
  const target = text === undefined ? undefined : descriptorExport(parseCodeSource(file!, text));
  if (file === undefined || target === undefined || target.from !== imported!.name)
    return `The member ${key} is not a descriptor exported from a file of this project.`;
  const options = target.call.arguments[0];
  const declared =
    options !== undefined && ts.isObjectLiteralExpression(options)
      ? literalText(idOf(options))
      : undefined;
  if (declared !== undefined && declared.includes("."))
    return { file, name: nameOfStoredId(declared) };
  // Under maps a one-word `id` is stored as written; the name form would prefix the service.
  if (declared !== undefined)
    return `The member ${key} declares the one-word id "${declared}", which the name form stores as ${service}.${declared}.`;
  if (kind === "function" && DERIVED[target.factory] === "function") {
    // A map derives the stored ID from the key; the name form from the file, or an `id`.
    const before = encodeMemberId(folder, key) ?? `${folder}.${key}`;
    const word = descriptorWord({ file });
    const after = `${folder}.${key}`;
    return {
      file,
      name: nameOfStoredId(after),
      ...(word === key ? {} : { id: key }),
      ...(before === after ? {} : { move: [before, after] as const }),
    };
  }
  if (options === undefined || !ts.isObjectLiteralExpression(options))
    return `The member ${key} has no options object to write its id into.`;
  // Any other kind keeps the stored ID it has: write it as its id.
  const before = encodeSourceId({
    kind: kind as SourceFactoryKind,
    source: file,
    exportName: target.from,
    exportKind: target.from === "default" ? "default" : "named",
    ...(target.binding === undefined ? {} : { binding: target.binding }),
  });
  if (before === undefined) return `The member ${key} has no stored ID to keep.`;
  return { file, name: nameOfStoredId(before), id: before };
}

/** The module and imported name of a local binding. */
function importOf(source: CodeSource, local: string) {
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier))
      continue;
    const clause = statement.importClause;
    const module = statement.moduleSpecifier.text;
    if (clause?.name?.text === local) return { module, name: "default" };
    const named = clause?.namedBindings;
    if (named !== undefined && ts.isNamedImports(named))
      for (const element of named.elements)
        if (element.name.text === local)
          return { module, name: (element.propertyName ?? element.name).text };
  }
  return undefined;
}

/** The initializer of `id: <value>` in an options object. */
function idOf(options: ts.ObjectLiteralExpression): ts.Expression | undefined {
  const property = objectProperty(options, "id");
  return property !== undefined && ts.isPropertyAssignment(property)
    ? property.initializer
    : undefined;
}
