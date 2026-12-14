/**
 * Reads, from source text alone, whether a file belongs to a service written in the name form
 * (design D1): its `service.ts` exports the service by name and declares no member map.
 */
import { camelCaseSegment } from "relkit/contracts";

const MEMBER_MAP = /\b(?:functions|events|tasks|jobs)\s*:\s*\{/;
const NAMED_SERVICE = /export\s+const\s+[A-Za-z_$][\w$]*\s*=\s*define\w*Service\s*\(/;

/**
 * The service folder of a file: the nearest folder above it with a `service.ts`.
 * @param path - Project-relative path of the file.
 * @param sources - Every authored source, by project-relative path.
 * @returns The folder, ending with `/`, and the text of its `service.ts`; undefined outside one.
 */
export function serviceFolderOf(
  path: string,
  sources: ReadonlyMap<string, string>,
): { readonly folder: string; readonly text: string } | undefined {
  const parts = path.replaceAll("\\", "/").split("/").slice(0, -1);
  for (let length = parts.length; length > 0; length--) {
    const folder = `${parts.slice(0, length).join("/")}/`;
    const text = sources.get(`${folder}service.ts`);
    if (text !== undefined) return { folder, text };
  }
  return undefined;
}

/**
 * Whether a service's source is in the name form.
 * @param text - Text of its `service.ts`.
 * @returns True when it exports the service by name and declares no member map.
 */
export const isNameFormService = (text: string): boolean =>
  NAMED_SERVICE.test(text) && !/export\s+default\b/.test(text) && !MEMBER_MAP.test(text);

/**
 * The name of the name-form service a file belongs to.
 * @param path - Project-relative path of the file.
 * @param sources - Every authored source, by project-relative path.
 * @returns The service's name, or undefined when the file keeps the earlier derivation.
 */
export function nameFormServiceFor(
  path: string,
  sources: ReadonlyMap<string, string>,
): string | undefined {
  const service = serviceFolderOf(path, sources);
  if (service === undefined || !isNameFormService(service.text)) return undefined;
  const name = service.folder
    .split("/")
    .filter((part) => part !== "")
    .at(-1);
  return name === undefined ? undefined : camelCaseSegment(name);
}
