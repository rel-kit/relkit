/**
 * Types of `export-importers.ts`, the report of which files import each export path of
 * `packages/relkit/package.json`.
 */

/** Where a file sits, for the columns of the report. */
export type ImporterArea =
  "generated" | "packages" | "integrations" | "templates" | "examples" | "docs" | "tests";

/** Importers of one export path, by area. */
export type ExportImporters = Record<ImporterArea, Set<string>>;

/** How often each `relkit` specifier appears in one file, as a real import and in total. */
export interface FileSpecifiers {
  readonly imports: Map<string, number>;
  readonly mentions: Map<string, number>;
}

/** How to read one file. */
export interface SpecifierOptions {
  /** The file is JavaScript or TypeScript, so its own imports can be told from other mentions. */
  readonly script: boolean;
}

/** How to render the report. */
export interface RenderOptions {
  /** List every importer of a path instead of the first five. */
  readonly full: boolean;
}
