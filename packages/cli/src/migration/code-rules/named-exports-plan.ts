/**
 * Plans rule `named-exports` from source text alone: for each descriptor file under `src/`, the
 * export it has, the word it moves to (design D2), and the `id` to write where the stored ID would
 * otherwise follow the export's name. The compiler's own derivation decides that, before and after.
 */
import { posix } from "node:path";
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import { encodeSourceId } from "../../compiler/discovery/source-id.js";
import { codeSyntax as ts, parseCodeSource, type CodeSource } from "../code-parser.js";
import { literalText, objectProperty } from "../code-edits.js";
import type { CodeRuleContext } from "../code-migration.types.js";
import type { SourceFactoryKind } from "../../compiler/discovery/source-facts.types.js";
import { RESERVED_WORDS } from "../../rename/reserved-words.js";
import { isNameFormService, serviceFolderOf } from "./name-form-source.js";
import { nameFormOrListedServiceFor, serviceListsPlan } from "./service-name-lists-plan.js";
import {
  DERIVED,
  declares,
  descriptorExport,
  wordAlias,
  isServiceFactory,
  type DescriptorExport,
} from "./named-exports-source.js";

/** What the rule does to one descriptor file. */
export interface ExportChange {
  readonly path: string;
  readonly from: string;
  readonly word: string;
  /** The `id` to write so that the stored ID stays the same. */
  readonly id?: string;
  /** Why the file is left as it is. */
  readonly blocked?: string;
}

const plans = new WeakMap<ReadonlyMap<string, string>, ReadonlyMap<string, ExportChange>>();

/**
 * The plan for a project, computed once per set of sources.
 * @param context - Rule context with every source.
 * @returns Changes by project-relative path; files that already match are absent.
 */
export function namedExportsPlan(context: CodeRuleContext): ReadonlyMap<string, ExportChange> {
  const cached = plans.get(context.sources);
  if (cached !== undefined) return cached;
  const plan = new Map<string, ExportChange>();
  for (const [path, text] of context.sources) {
    if (
      !/^src\/.*\.tsx?$/.test(path) ||
      path.endsWith(".d.ts") ||
      !/\bdefine\w*\(|\.asTool\(/.test(text)
    )
      continue;
    const source = parseCodeSource(path, text);
    const found = descriptorExport(source);
    const change = found === undefined ? undefined : planFile(path, found, context);
    if (change !== undefined) plan.set(path, withCollision(source, change, found?.binding));
  }
  plans.set(context.sources, plan);
  return plan;
}

/**
 * Blocks a change whose word another binding of the file already holds, so that no import of the
 * file is rewritten to an export the file keeps.
 * @param source - Parsed descriptor file.
 * @param change - The planned change.
 * @param binding - The descriptor's binding, if it has one.
 * @returns The change, blocked when the word cannot be exported.
 */
function withCollision(
  source: CodeSource,
  change: ExportChange,
  binding: string | undefined,
): ExportChange {
  if (change.blocked !== undefined || binding === change.word) return change;
  if (!declares(source, change.word) || wordAlias(source, change.word) !== undefined) return change;
  return {
    ...change,
    blocked: `${change.word} is already declared in this file, so the export stays ${change.from}.`,
  };
}

/**
 * Decides the word and any `id` for one descriptor file.
 * @param path - Project-relative path.
 * @param found - The file's descriptor export.
 * @param context - Rule context with every source.
 * @returns The change, or undefined when the export is already the word.
 */
function planFile(
  path: string,
  found: DescriptorExport,
  context: CodeRuleContext,
): ExportChange | undefined {
  const service = isServiceFactory(found.factory);
  if (found.factory === "defineServiceRoutes" && found.from !== "default") return undefined;
  const options = found.call.arguments[0];
  // An id rule service-name-lists writes in the same run counts as declared.
  const declared =
    serviceListsPlan(context).ids.get(path) ??
    (options !== undefined && ts.isObjectLiteralExpression(options)
      ? literalText(idInitializer(options))
      : undefined);
  const nameForm = nameFormOrListedServiceFor(path, context) !== undefined;
  const kind = service ? "service" : DERIVED[found.factory];
  const exportKind = found.from === "default" ? ("default" as const) : ("named" as const);
  const derive = (exportName: string, kindOf: "default" | "named", binding?: string) => {
    if (kind === undefined || declared !== undefined || (nameForm && !service)) return undefined;
    try {
      return encodeSourceId({
        kind: kind as SourceFactoryKind,
        source: path,
        exportName,
        exportKind: kindOf,
        ...(binding === undefined ? {} : { binding }),
      });
    } catch {
      return undefined;
    }
  };
  const before = derive(found.from, exportKind, found.binding);
  const stored = declared ?? before;
  let word: string;
  if (found.factory === "defineServiceRoutes") word = "routes";
  else if (found.factory === "defineEnv") word = "env";
  else if (service) word = camelCaseSegment(posix.basename(posix.dirname(path)));
  else word = descriptorWord(stored === undefined ? { file: path } : { file: path, id: stored });
  if (found.from === word) return undefined;
  if (RESERVED_WORDS.has(word))
    return {
      path,
      from: found.from,
      word,
      blocked: `Its word ${word} is a reserved word, so no export can have it. Give it another name with relkit rename, then run relkit migrate again.`,
    };
  if (
    service &&
    !isNameFormService(context.sources.get(path) ?? "") &&
    movesToNameForm(path, context)
  )
    return {
      path,
      from: found.from,
      word,
      blocked:
        "Exporting this service by name moves it to the name form, which changes the stored IDs of the descriptors beside it. relkit migrate moves a service with member maps as a whole; give this one member maps or ids first.",
    };
  const after = derive(word, "named", word);
  if (before === undefined || before === after) return { path, from: found.from, word };
  if (options === undefined || !ts.isObjectLiteralExpression(options))
    return {
      path,
      from: found.from,
      word,
      blocked: `Its stored ID ${before} follows the export's name. Add id: "${before}" to its options, then run relkit migrate again.`,
    };
  return { path, from: found.from, word, id: before };
}

/**
 * Whether naming a default-exported service without member maps would move other files' IDs.
 * @param path - The service's `service.ts`.
 * @param context - Rule context with every source.
 * @returns True when a descriptor file whose ID the name form derives lives in its folder.
 */
function movesToNameForm(path: string, context: CodeRuleContext): boolean {
  const text = context.sources.get(path) ?? "";
  if (/\b(?:functions|events|tasks|jobs)\s*:\s*\{/.test(text)) return false;
  const folder = serviceFolderOf(path, context.sources)?.folder ?? `${posix.dirname(path)}/`;
  // Only a descriptor whose ID the name form derives moves: not an entity, a route map or a job.
  const kept = new Set(["defineServiceRoutes", "defineEnv", "defineJob"]);
  return [...context.sources].some(([other, otherText]) => {
    if (other === path || !other.startsWith(folder) || !/\.tsx?$/.test(other)) return false;
    const found = /\bdefine\w*\(|\.asTool\(/.test(otherText)
      ? descriptorExport(parseCodeSource(other, otherText))
      : undefined;
    return found !== undefined && !kept.has(found.factory) && !isServiceFactory(found.factory);
  });
}

/**
 * The initializer of an options object's `id`, when it is written as `id: <value>`.
 * @param options - The options object.
 * @returns The initializer, or undefined.
 */
function idInitializer(options: ts.ObjectLiteralExpression): ts.Expression | undefined {
  const property = objectProperty(options, "id");
  return property !== undefined && ts.isPropertyAssignment(property)
    ? property.initializer
    : undefined;
}
