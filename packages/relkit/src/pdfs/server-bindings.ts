/**
 * Binds every PDF of an application to its template, its fonts and the files its images read,
 * from the compiled graph and the runtime manifest. The fonts are files only: Inter, which ships
 * with RelKit, and every file under `src/templates/pdfs/fonts/`. They are registered with the
 * engine once, on the first render, so the engine's own built-in font is never used.
 */
import type { PdfBinding, PdfFonts, PdfTemplateLoader } from "./client.types.js";
import { loadPdfEngine } from "./engine.js";

/**
 * The default font: its family and its files, which ship with `relkit` under `assets/fonts/`.
 * @experimental PDFs are Labs and can change in any release.
 */
export const DEFAULT_PDF_FONT = Object.freeze({
  family: "Inter",
  files: Object.freeze([
    Object.freeze({ file: "Inter-Regular.woff2", weight: 400 }),
    Object.freeze({ file: "Inter-Bold.woff2", weight: 700 }),
  ]),
});

/** File extensions RelKit registers as fonts.
 * @experimental PDFs are Labs and can change in any release. */
export const PDF_FONT_EXTENSIONS: readonly string[] = Object.freeze([
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
]);

/**
 * What the server knows when it binds the PDFs.
 * @experimental PDFs are Labs and can change in any release.
 */
export interface PdfServerOptions {
  /** The compiled application graph; its `pdf` nodes are read. */
  readonly graph: { readonly nodes: readonly unknown[] };
  /** The template loader of each PDF, by PDF id, from the runtime manifest. */
  readonly templates: Readonly<Record<string, PdfTemplateLoader>>;
  /** Reads a file of the default font by its name, such as `Inter-Regular.woff2`. */
  readonly readDefaultFont: (file: string) => Promise<Uint8Array>;
  /** Lists the application's font files, as paths under `src/templates/pdfs/`, such as
   * `fonts/Lora.ttf`; called once, on the first render. */
  readonly listFonts: () => Promise<readonly string[]>;
  /** Reads a file by its path under `src/templates/pdfs/`; undefined when no file is there. */
  readonly readAsset: (path: string) => Promise<Uint8Array | undefined>;
}

/**
 * Binds the PDFs of an application.
 * @param options - The graph, the template loaders and the file readers.
 * @returns A binding for every PDF that has a template loader, by PDF id.
 * @example const bindings = createPdfBindings({ graph, templates, readDefaultFont, listFonts, readAsset });
 * @experimental PDFs are Labs and can change in any release.
 */
export function createPdfBindings(options: PdfServerOptions): Readonly<Record<string, PdfBinding>> {
  let fonts: Promise<PdfFonts> | undefined;
  const loadFonts = () =>
    (fonts ??= registerFonts(options).catch((cause: unknown) => {
      fonts = undefined;
      throw cause;
    }));
  const readImage = (path: string) => options.readAsset(path);
  const bindings: Record<string, PdfBinding> = {};
  for (const node of options.graph.nodes) {
    if (node === null || typeof node !== "object") continue;
    const { kind, id } = node as { readonly kind?: unknown; readonly id?: unknown };
    if (kind !== "pdf" || typeof id !== "string") continue;
    const loadTemplate = options.templates[id];
    if (loadTemplate === undefined) continue;
    bindings[id] = Object.freeze({
      loadTemplate,
      engine: loadPdfEngine,
      fonts: loadFonts,
      readImage,
    });
  }
  return Object.freeze(bindings);
}

async function registerFonts(options: PdfServerOptions): Promise<PdfFonts> {
  const engine = await loadPdfEngine();
  const families: string[] = [];
  const add = (registered: readonly { readonly name: string }[]) => {
    for (const { name } of registered) if (!families.includes(name)) families.push(name);
  };
  for (const { file, weight } of DEFAULT_PDF_FONT.files)
    add(
      await engine.registerFont({
        name: DEFAULT_PDF_FONT.family,
        data: await options.readDefaultFont(file),
        weight,
        style: "normal",
      }),
    );
  for (const path of await options.listFonts()) {
    const data = await options.readAsset(path);
    if (data === undefined)
      throw new Error(`The PDF font file src/templates/pdfs/${path} is missing.`);
    add(await engine.registerFont({ data }));
  }
  return Object.freeze({ fallback: DEFAULT_PDF_FONT.family, families: Object.freeze(families) });
}
