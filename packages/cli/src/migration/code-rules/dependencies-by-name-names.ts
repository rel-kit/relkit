/**
 * Names for rule `dependencies-by-name` (design D3), read from source alone: the name of the
 * descriptor an imported binding holds, and which constants descriptor or prompt an ambient
 * `context.constants.<key>` or `context.prompts.<export>` reads.
 */
import { posix } from "node:path";
import { descriptorName, nameOfStoredId } from "relkit/contracts";
import { encodeSourceId } from "../../compiler/discovery/source-id.js";
import type { SourceFactoryKind } from "../../compiler/discovery/source-facts.types.js";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { literalText, objectProperty, propertyName } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import { importModule, resolveSource } from "./descriptor-bindings.js";
import {
  DERIVED,
  descriptorExport,
  isServiceFactory,
  optionsIndex,
} from "./named-exports-source.js";
import { nameFormOrListedServiceFor, serviceListsPlan } from "./service-name-lists-plan.js";

/** A resolved name, or why there is none. */
export type NameResult = { readonly name: string } | { readonly reason: string };

/**
 * The name of the descriptor a file defines.
 * @param file - Project-relative path of the descriptor's file.
 * @param context - Rule context with every source.
 * @returns Its name, or why it has none.
 */
export function nameOfFile(file: string, context: CodeRuleContext): NameResult {
  const text = context.sources.get(file);
  const found = text === undefined ? undefined : descriptorExport(parseCodeSource(file, text));
  if (found === undefined) return { reason: `${file} defines no descriptor.` };
  const options = found.call.arguments[optionsIndex(found.factory)];
  const id = serviceListsPlan(context).ids.get(file) ?? literalId(options);
  // A database service is listed by its id, the name `context.databases` uses.
  if (isServiceFactory(found.factory)) return { name: id ?? posix.basename(posix.dirname(file)) };
  if (id?.includes(".") === true) return { name: nameOfStoredId(id) };
  // A job without a dotted `id` is stored under its bare `name`, which has no service.
  if (found.factory === "defineJob")
    return { reason: `${file} defines a job whose stored ID has no service, so it has no name.` };
  const service = nameFormOrListedServiceFor(file, context);
  if (service !== undefined)
    return { name: descriptorName({ service, file, ...(id === undefined ? {} : { id }) }) };
  const kind = DERIVED[found.factory];
  try {
    const stored =
      kind === undefined
        ? undefined
        : encodeSourceId({
            kind: kind as SourceFactoryKind,
            source: file,
            exportName: found.from,
            exportKind: found.from === "default" ? "default" : "named",
            ...(found.binding === undefined ? {} : { binding: found.binding }),
          });
    if (stored?.includes(".") === true) return { name: nameOfStoredId(stored) };
  } catch {
    // An ID the encoder refuses has no name to list.
  }
  return { reason: `${file} has no stored ID with a service, so it has no name to list.` };
}

/**
 * The name of the descriptor a local binding of a file imports.
 * @param source - The importing file.
 * @param binding - The local binding.
 * @param context - Rule context with every source.
 * @returns Its name, or why it has none.
 */
export function nameOfBinding(
  source: CodeSource,
  binding: string,
  context: CodeRuleContext,
): NameResult {
  const module = importModule(source, binding);
  const file = module === undefined ? undefined : resolveSource(context, source.fileName, module);
  if (file === undefined)
    return { reason: `${binding} is not imported from a file of this project.` };
  return nameOfFile(file, context);
}

/** The ambient values of the earlier form, by key: constants by value key, prompts by export. */
export interface ValueNames {
  readonly constants: ReadonlyMap<string, string>;
  readonly prompts: ReadonlyMap<string, string>;
}

const indexes = new WeakMap<ReadonlyMap<string, string>, ValueNames>();

/**
 * Which descriptor each ambient constant key and prompt export comes from.
 * @param context - Rule context with every source.
 * @returns Names by key; a key two descriptors define is left out.
 */
export function valueNames(context: CodeRuleContext): ValueNames {
  const cached = indexes.get(context.sources);
  if (cached !== undefined) return cached;
  const constants = new Map<string, string>();
  const prompts = new Map<string, string>();
  const shared = new Set<string>();
  const add = (map: Map<string, string>, key: string, name: string) => {
    if (map.has(key) && map.get(key) !== name) shared.add(`${map === constants}:${key}`);
    map.set(key, name);
  };
  for (const [file, text] of context.sources) {
    if (!/\bdefine(?:Constants|Prompt)\s*\(/.test(text)) continue;
    const found = descriptorExport(parseCodeSource(file, text));
    if (found?.factory !== "defineConstants" && found?.factory !== "definePrompt") continue;
    const named = nameOfFile(file, context);
    if (!("name" in named)) continue;
    if (found.factory === "definePrompt") add(prompts, found.from, named.name);
    else {
      const values = found.call.arguments[0];
      if (values !== undefined && ts.isObjectLiteralExpression(values))
        for (const property of values.properties) {
          const key = property.name === undefined ? undefined : propertyName(property.name);
          if (key !== undefined) add(constants, key, named.name);
        }
    }
  }
  for (const entry of shared) {
    const [isConstants, key] = [entry.startsWith("true:"), entry.slice(entry.indexOf(":") + 1)];
    (isConstants ? constants : prompts).delete(key);
  }
  const index = { constants, prompts };
  indexes.set(context.sources, index);
  return index;
}

/** The literal `id` of an options object. */
function literalId(options: ts.Expression | undefined): string | undefined {
  return literalOption(options, "id");
}

/** The literal string an option of an options object holds. */
function literalOption(options: ts.Expression | undefined, key: string): string | undefined {
  if (options === undefined || !ts.isObjectLiteralExpression(options)) return undefined;
  const property = objectProperty(options, key);
  return property !== undefined && ts.isPropertyAssignment(property)
    ? literalText(property.initializer)
    : undefined;
}

/**
 * The path of a name under its kind on the context: `orders.prices`, or `orders["cache.prices"]`.
 * @param name - A listed name.
 * @returns The path text.
 */
export function contextPath(name: string): string {
  const dot = name.indexOf(".");
  if (dot < 0) return name;
  const rest = name.slice(dot + 1);
  return /^[A-Za-z_$][\w$]*$/.test(rest) ? name : `${name.slice(0, dot)}[${JSON.stringify(rest)}]`;
}
