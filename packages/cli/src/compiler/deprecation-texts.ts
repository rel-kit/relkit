/**
 * The texts of the deprecations `relkit check` reads from evaluated descriptors, shared with the
 * editor plugin, which shows the same warnings from syntax at their place (design D17, D19). Each
 * builder returns the code, the message and the suggestion; the caller adds the location.
 */
import type { DeprecationText } from "./deprecation-texts.types.js";

const DEPENDENCIES_GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#dependencies-by-name";

/**
 * `RELKIT_EXPORT_DEFAULT`: a descriptor that is its file's default export (design D2).
 * @param kind - The descriptor's kind, such as `function`.
 * @param word - Its word, which names the export.
 * @returns The warning's text.
 */
export const exportDefaultText = (kind: string, word: string): DeprecationText => ({
  code: "RELKIT_EXPORT_DEFAULT",
  message: `This ${kind} is the file's default export.`,
  suggestion: `Export it by name: export const ${word} = …. relkit migrate rewrites the export and its imports.`,
});

/**
 * `RELKIT_EXPORT_NAME`: a descriptor exported under another name than its word (design D2).
 * @param kind - The descriptor's kind, such as `function`.
 * @param exported - The name it is exported as.
 * @param word - Its word.
 * @returns The warning's text.
 */
export const exportNameText = (kind: string, exported: string, word: string): DeprecationText => ({
  code: "RELKIT_EXPORT_NAME",
  message: `This ${kind} is exported as ${exported}, not as its word ${word}.`,
  suggestion: `Export it as ${word}. relkit migrate renames it without changing its stored ID.`,
});

/** `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS`: a service that maps its members by key (design D7). */
export const MEMBER_MAPS_TEXT: DeprecationText = {
  code: "RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS",
  message:
    'This service maps its members by key. List them by name instead, such as functions: ["orders.createOrder"].',
  suggestion:
    "Run relkit migrate: rule service-name-lists lists the members by name and keeps every durable stored ID.",
};

/**
 * `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS`: dependencies declared as maps of imported descriptors
 * (design D3).
 * @param lists - Each map's kind with the names that replace its entries, already quoted, `…`
 * where no name is known.
 * @returns The warning's text, with the lists that replace the maps.
 */
export function dependencyMapText(
  lists: readonly (readonly [string, readonly string[]])[],
): DeprecationText {
  const kinds = lists.map(([kind, names]) => `${kind}: [${names.join(", ")}]`);
  return {
    code: "RELKIT_DEPRECATED_DEPENDENCY_IMPORTS",
    message: `This definition declares dependencies as maps of imported descriptors. Name them in lists instead: dependencies: { ${kinds.join(", ")} }.`,
    suggestion: `Run relkit migrate: rule dependencies-by-name writes the lists and the handler paths. See ${DEPENDENCIES_GUIDE}.`,
  };
}
