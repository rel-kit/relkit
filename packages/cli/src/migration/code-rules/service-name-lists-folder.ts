/**
 * The descriptors of a converting service that are not its members, for rule `service-name-lists`
 * (design D7). In the name form a descriptor without `id` takes `<service>.<word>` from its file
 * and a one-word `id` gains the service; under maps both kept other IDs. Each such stored ID is kept
 * by writing it as `id`, or the conversion stops when it cannot be kept.
 */
import { posix } from "node:path";
import { descriptorWord, nameOfStoredId } from "relkit/contracts";
import { encodeSourceId } from "../../compiler/discovery/source-id.js";
import type { SourceFactoryKind } from "../../compiler/discovery/source-facts.types.js";
import { codeSyntax as ts, parseCodeSource } from "../code-parser.js";
import { literalText, objectProperty } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import {
  DERIVED,
  descriptorExport,
  isServiceFactory,
  optionsIndex,
} from "./named-exports-source.js";

/** Kinds whose stored ID data is keyed by even though the compiler derives it (design D1). */
const KEYED = new Set(["tool", "agent", "middleware", "transform"]);

/**
 * The `id` each non-member descriptor of a service needs, or why the service keeps its maps.
 * @param path - The service's `service.ts`.
 * @param service - The service's name.
 * @param members - Files already planned as members.
 * @param context - Rule context with every source.
 * @returns The ids by file, or the reason the conversion stops.
 */
export function folderIds(
  path: string,
  service: string,
  members: ReadonlySet<string>,
  context: CodeRuleContext,
): ReadonlyMap<string, string> | string {
  const folder = `${posix.dirname(path)}/`;
  const ids = new Map<string, string>();
  for (const [file, text] of context.sources) {
    if (!file.startsWith(folder) || file === path || members.has(file)) continue;
    if (!/\.[cm]?[jt]sx?$/.test(file) || !text.includes("define")) continue;
    const found = descriptorExport(parseCodeSource(file, text));
    if (found === undefined || isServiceFactory(found.factory)) continue;
    const options = found.call.arguments[optionsIndex(found.factory)];
    const property =
      options !== undefined && ts.isObjectLiteralExpression(options)
        ? objectProperty(options, "id")
        : undefined;
    const declared =
      property !== undefined && ts.isPropertyAssignment(property)
        ? literalText(property.initializer)
        : undefined;
    if (declared !== undefined) {
      if (!declared.includes("."))
        return `${file} declares the one-word id "${declared}", which the name form stores as ${service}.${declared}.`;
      continue;
    }
    // A LangChain graph is an agent whose ID derives as `defineAgent`'s does.
    const kind = DERIVED[found.factory] ?? (found.factory === "defineGraph" ? "agent" : undefined);
    if (kind === undefined) continue;
    const before = encodeSourceId({
      kind: kind as SourceFactoryKind,
      source: file,
      exportName: found.from,
      exportKind: found.from === "default" ? "default" : "named",
      ...(found.binding === undefined ? {} : { binding: found.binding }),
    });
    const after = `${service}.${descriptorWord({ file })}`;
    if (before !== undefined && !before.includes("."))
      return `${file} has the one-word stored ID "${before}", which the name form stores as ${service}.${before}.`;
    const index = optionsIndex(found.factory);
    const writable =
      options === undefined
        ? index === 1 && found.call.arguments[0] !== undefined
        : ts.isObjectLiteralExpression(options);
    if (before === undefined || nameOfStoredId(before) === after) {
      if (before !== undefined && KEYED.has(kind) && before !== after) {
        if (!writable)
          return `${file} has no options object to write its stored ID ${before} into.`;
        ids.set(file, before);
      }
      continue;
    }
    if (!writable) return `${file} has no options object to write its stored ID ${before} into.`;
    ids.set(file, before);
  }
  return ids;
}
