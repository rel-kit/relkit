/**
 * Binds every PDF of a test application to its template, the Inter font that ships with `relkit`
 * and the files under the project's `src/templates/pdfs/`, so `context.pdfs.<name>.render()`
 * renders in a test as it does under `relkit dev`.
 */
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { createPdfBindings, PDF_FONT_EXTENSIONS, type PdfServerOptions } from "relkit/pdfs/runtime";
import type { TestApplicationArtifacts } from "./application-registry.types.js";
import type { TestFakes } from "./fakes.types.js";

/**
 * Registers a client binding for every PDF the application defines.
 * @param artifacts - The application's generated graph and template loaders, if any.
 * @param fakes - The test runtime's dependency sources.
 * @param projectRoot - The application's root, which holds `src/templates/pdfs/`.
 */
export function bindTestPdfs(
  artifacts: TestApplicationArtifacts | undefined,
  fakes: TestFakes,
  projectRoot: string,
): void {
  const templates = artifacts?.pdfTemplates ?? {};
  if (artifacts === undefined || Object.keys(templates).length === 0) return;
  const folder = join(projectRoot, "src", "templates", "pdfs");
  const bindings = createPdfBindings({
    graph: artifacts.graph as PdfServerOptions["graph"],
    templates: templates as PdfServerOptions["templates"],
    readDefaultFont: async (file) => readFile(join(relkitFonts(projectRoot), file)),
    listFonts: () => fontFiles(folder),
    readAsset: (path) => readAsset(folder, path),
  });
  for (const [id, binding] of Object.entries(bindings)) fakes.setClient("pdfs", id, binding);
}

/** The `assets/fonts` folder of the `relkit` the project resolves. */
function relkitFonts(projectRoot: string): string {
  for (let directory = projectRoot; ; directory = dirname(directory)) {
    const fonts = join(directory, "node_modules", "relkit", "assets", "fonts");
    if (existsSync(fonts)) return fonts;
    if (dirname(directory) === directory)
      throw new Error(
        "The relkit package does not resolve from the project, so its PDF font is missing.",
      );
  }
}

/** The application's font files, as paths under `src/templates/pdfs/`, sorted. */
async function fontFiles(folder: string): Promise<readonly string[]> {
  const fonts = join(folder, "fonts");
  if (!existsSync(fonts)) return [];
  const names = await readdir(fonts, { recursive: true });
  return names
    .map((name) => String(name).split(sep).join("/"))
    .filter((name) =>
      PDF_FONT_EXTENSIONS.some((extension) => name.toLowerCase().endsWith(extension)),
    )
    .sort()
    .map((name) => `fonts/${name}`);
}

/** A file under `src/templates/pdfs/`, or undefined when it is missing or outside the folder. */
async function readAsset(folder: string, path: string): Promise<Uint8Array | undefined> {
  const file = resolve(folder, path);
  const inside = relative(folder, file);
  if (inside.startsWith("..") || isAbsolute(inside) || !existsSync(file)) return undefined;
  return readFile(file);
}
