/** Finds the descriptor a rename names and checks the new name (design D15). */
import { camelCaseSegment, descriptorWord } from "relkit/contracts";
import { parseCodeSource } from "../migration/code-parser.js";
import { isNameFormService } from "../migration/code-rules/name-form-source.js";
import { descriptorIdOf } from "./rename-source.js";
import { RESERVED_WORDS } from "./reserved-words.js";
import type { RenameKind, RenameRefusal, RenameRequest, RenameTarget } from "./rename.types.js";

/** The file suffix of each kind; an event function is a `.function.ts` file. */
export const KIND_SUFFIX: Readonly<Record<RenameKind, string>> = {
  function: "function",
  "event-function": "function",
  event: "event",
  task: "task",
  job: "job",
  cache: "cache",
  bucket: "bucket",
  channel: "channel",
  error: "error",
  constants: "constants",
  prompt: "prompt",
  tool: "tool",
  transform: "transform",
  agent: "agent",
  email: "email",
  pdf: "pdf",
  notification: "notification",
};

/**
 * The kind of a descriptor file by its `.<suffix>.ts` name, the one rule `descriptorsOf` and the
 * editor plugin read; a function file that calls `defineEventFunction` is an event function's.
 * @param path - The file's path.
 * @param text - Its text.
 * @returns The kind, or undefined for a file of no renamed kind.
 */
export function kindOfFile(path: string, text: string): RenameKind | undefined {
  const suffix = /\.([a-z]+)\.ts$/.exec(path)?.[1];
  if (suffix === "function")
    return text.includes("defineEventFunction") ? "event-function" : "function";
  return (Object.keys(KIND_SUFFIX) as RenameKind[]).find((kind) => KIND_SUFFIX[kind] === suffix);
}

/** Every descriptor of a kind in the application, with its service and word. */
export function descriptorsOf(
  sources: ReadonlyMap<string, string>,
  kind: RenameKind,
): readonly RenameTarget[] {
  const services = [...sources.keys()]
    .filter((path) => path.startsWith("src/") && path.endsWith("/service.ts"))
    .map((path) => path.slice(0, -"service.ts".length))
    .sort((a, b) => b.length - a.length);
  return [...sources].flatMap(([path, text]) => {
    if (kindOfFile(path, text) !== kind) return [];
    const folder =
      kind === "transform"
        ? transformFolder(path)
        : services.find((candidate) => path.startsWith(candidate));
    if (folder === undefined) return [];
    const id = descriptorIdOf(parseCodeSource(path, text));
    const service = camelCaseSegment(folder.split("/").filter(Boolean).at(-1) ?? "");
    return [
      {
        path,
        folder,
        service,
        word: descriptorWord(id === undefined ? { file: path } : { file: path, id }),
        nameForm:
          kind === "transform" || isNameFormService(sources.get(`${folder}service.ts`) ?? ""),
      },
    ];
  });
}

/** A transform's folder, `src/routes/transforms/<service>/`, which names its service. */
function transformFolder(path: string): string | undefined {
  return /^src\/routes\/transforms\/[^/]+\//.exec(path)?.[0];
}

/**
 * The descriptor a rename names, or why the rename is refused.
 * @param sources - Every authored source, by project-relative path.
 * @param request - The rename.
 * @returns The target and its new word, or a refusal naming the conflict.
 */
export function renameTarget(
  sources: ReadonlyMap<string, string>,
  request: RenameRequest,
): { readonly target: RenameTarget; readonly word: string } | RenameRefusal {
  const [service, word] = split(request.from);
  const [toService, toWord] = split(request.to);
  const all = descriptorsOf(sources, request.kind);
  const target = all.find((entry) => entry.service === service && entry.word === word);
  if (target === undefined)
    return {
      code: "RELKIT_RENAME_UNKNOWN",
      message: `No ${request.kind} is named ${request.from}.`,
    };
  if (toWord === undefined || RESERVED_WORDS.has(toWord))
    return {
      code: "RELKIT_RENAME_INVALID",
      message:
        toWord === undefined
          ? `${request.to} is not a name such as orders.fetchOrder.`
          : `${toWord} is a word TypeScript reserves, so it cannot name an export. Choose another word.`,
    };
  // A map service names a function by its member key, which this rename does not follow.
  if (!target.nameForm && KIND_SUFFIX[request.kind] === "function")
    return {
      code: "RELKIT_RENAME_MAP_SERVICE",
      message: `The service ${service} maps its members by key, so a function's name is its key there. Run relkit migrate to list its members by name, then rename.`,
    };
  if (toService !== service)
    return {
      code: "RELKIT_RENAME_SERVICE",
      message: `${request.to} belongs to the service ${toService}. A rename keeps the service ${service}; move the file to change it.`,
    };
  const taken = all.find((entry) => entry.service === service && entry.word === toWord);
  if (taken !== undefined)
    return {
      code: "RELKIT_RENAME_TAKEN",
      message: `The ${request.kind} ${request.to} exists already: ${taken.path}.`,
    };
  return { target, word: toWord };
}

/** `<service>.<word>`, split; a name with another shape has no word. */
const split = (name: string): readonly [string, string | undefined] => {
  const parts = name.split(".");
  return parts.length === 2 && /^[a-z][A-Za-z0-9]*$/.test(parts[1] ?? "")
    ? [parts[0] ?? "", parts[1]]
    : [parts[0] ?? "", undefined];
};
