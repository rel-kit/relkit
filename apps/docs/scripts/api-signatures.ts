/** Formats the signatures docgen prints on one line, with the repository's Prettier. */
import { format } from "prettier";

/** Prettier options for a signature; 80 columns puts a long signature one parameter per line. */
const options = {
  parser: "typescript",
  printWidth: 80,
  semi: true,
  singleQuote: false,
  trailingComma: "all",
} as const;

/** Formats every distinct signature once. A signature Prettier cannot parse stays as printed.
 * @param codes - Signature code, without fences. @returns Formatted code by the original code. */
export async function formatSignatures(codes: readonly string[]): Promise<Map<string, string>> {
  const formatted = new Map<string, string>();
  await Promise.all(
    [...new Set(codes)].map(async (code) => {
      try {
        formatted.set(code, (await format(code, options)).trimEnd());
      } catch {
        // Docgen prints a few fragments that are not complete declarations; those stay as printed.
      }
    }),
  );
  return formatted;
}
