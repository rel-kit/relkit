/**
 * Rewrites the source of a pdfcn block file for a RelKit project: its local imports, the PDF
 * standard font names RelKit has no file for, and the sample logo path a RelKit render cannot read.
 */
import ts from "../typescript-parser.js";

/**
 * pdfcn's themes name the PDF standard fonts, which a RelKit render has no file for. Their CSS
 * generic keywords keep the intent and render with RelKit's default font until the application
 * adds its own under `src/templates/pdfs/fonts/`.
 */
const STANDARD_FONTS: ReadonlyMap<string, string> = new Map([
  ["Helvetica", "sans-serif"],
  ["Helvetica-Bold", "sans-serif"],
  ["Times-Roman", "serif"],
  ["Times-Bold", "serif"],
  ["Courier", "monospace"],
  ["Courier-Bold", "monospace"],
]);

/** pdfcn's sample logo is a site path; a RelKit render reads images under `src/templates/pdfs/`. */
const SAMPLE_LOGO = "/favicon.png";

/** A transparent one-pixel PNG that stands in for the sample logo. */
const PLACEHOLDER_LOGO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * Rewrites a block file's local module specifiers, standard font names and sample logo, leaving
 * package imports and comments.
 * @param source - The file's text.
 * @param name - Its name, for the parser.
 * @param rewrite - The new specifier for a local one.
 * @returns The rewritten text.
 */
export function rewriteBlockSource(
  source: string,
  name: string,
  rewrite: (specifier: string) => string,
): string {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, scriptKind(name));
  const edits: { start: number; end: number; text: string }[] = [];
  const replace = (literal: ts.StringLiteralLike, text: string) =>
    edits.push({ start: literal.getStart(file), end: literal.end, text: JSON.stringify(text) });
  const visit = (node: ts.Node): void => {
    const specifier = moduleSpecifier(node);
    if (specifier !== undefined) {
      if (/^(@\/|\.\.?\/)/.test(specifier.text)) replace(specifier, rewrite(specifier.text));
      return;
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const text =
        STANDARD_FONTS.get(node.text) ?? (node.text === SAMPLE_LOGO ? PLACEHOLDER_LOGO : undefined);
      if (text !== undefined) replace(node, text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return edits
    .sort((left, right) => right.start - left.start)
    .reduce((text, edit) => text.slice(0, edit.start) + edit.text + text.slice(edit.end), source);
}

/**
 * Finds the module specifier of an import, an export or an `import("…")` type.
 * @param node - Any node.
 * @returns The string literal, or undefined.
 */
function moduleSpecifier(node: ts.Node): ts.StringLiteral | undefined {
  const candidate =
    ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
      ? node.moduleSpecifier
      : ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
        ? node.argument.literal
        : undefined;
  return candidate !== undefined && ts.isStringLiteral(candidate) ? candidate : undefined;
}

/**
 * Picks the parser's script kind from the file name.
 * @param name - The file name.
 * @returns TSX for `.tsx`, else TS.
 */
function scriptKind(name: string): ts.ScriptKind {
  return name.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
}
