/**
 * Emits the PDF bindings of the generated server: each PDF's template, the default font and the
 * application's files under `src/templates/pdfs/`, which `relkit build` copies to `pdfs/` beside
 * the server folder. At start the server checks that the installed `takumi-pdf` is the pinned
 * version. An application with no PDF imports nothing of `relkit/pdfs/runtime`.
 */
import type { ApplicationGraph } from "relkit/graph";

/**
 * Whether the application defines a PDF.
 * @param graph - Compiled application graph.
 * @returns True when the graph has a PDF node.
 */
export function graphHasPdfs(graph: Pick<ApplicationGraph, "nodes">): boolean {
  return graph.nodes.some((node) => node.kind === "pdf");
}

/**
 * The imports of the PDF bindings, or none with no PDF.
 * @param graph - Compiled application graph.
 * @returns Generated source lines, or none.
 */
export function serverPdfsImport(graph: ApplicationGraph): string {
  return graphHasPdfs(graph)
    ? `import { createPdfBindings, ensurePdfEngine } from "relkit/pdfs/runtime";
import { createRequire as createPdfRequire } from "node:module";
import { readdir as readPdfDirectory } from "node:fs/promises";
import { pathToFileURL as pdfFileUrl } from "node:url";`
    : "";
}

/**
 * The PDF source of the generated server, or two no-op stand-ins with no PDF, so an application
 * without a PDF names nothing of the engine.
 * @param graph - Compiled application graph.
 * @returns Generated source.
 */
export function serverPdfsSource(graph: ApplicationGraph): string {
  return graphHasPdfs(graph)
    ? SERVER_PDFS_SOURCE
    : "\nasync function ensurePdfs() {}\nfunction pdfSources() {\n  return {};\n}\n";
}

/** Reads the PDF files of the build and binds the PDFs once, on the first invocation. */
const SERVER_PDFS_SOURCE = `
// var: provider startup checks the engine before this line runs.
var pdfServer;
const pdfRoot = new URL("../pdfs/", import.meta.url);
async function readPdfFile(url) {
  try {
    return new Uint8Array(await readFile(url));
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "EISDIR") return undefined;
    throw error;
  }
}
async function pdfFontFiles() {
  let names;
  try {
    names = await readPdfDirectory(new URL("assets/fonts/", pdfRoot), { recursive: true });
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
  return names.map((name) => String(name).replaceAll("\\\\", "/")).filter((name) => /\\.(?:ttf|otf|woff2?)$/i.test(name)).sort().map((name) => "fonts/" + name);
}
// The version of the takumi-pdf the server resolves, read from its package.json.
async function installedPdfEngineVersion() {
  let directory;
  try {
    directory = new URL("./", pdfFileUrl(createPdfRequire(import.meta.url).resolve("takumi-pdf")));
  } catch {
    return undefined;
  }
  for (;;) {
    const manifest = await readPdfFile(new URL("package.json", directory));
    if (manifest !== undefined) {
      const value = JSON.parse(new TextDecoder().decode(manifest));
      if (value.name === "takumi-pdf") return typeof value.version === "string" ? value.version : undefined;
    }
    const parent = new URL("../", directory);
    if (parent.href === directory.href) return undefined;
    directory = parent;
  }
}
async function ensurePdfs() {
  await ensurePdfEngine(await installedPdfEngineVersion());
}
function pdfSources() {
  pdfServer ??= createPdfBindings({
    graph,
    templates: runtimeManifest.templates?.pdfs ?? {},
    readDefaultFont: async (file) => {
      const bytes = await readPdfFile(new URL("fonts/" + file, pdfRoot));
      if (bytes === undefined) throw new Error("The default PDF font " + file + " is missing from the build; run relkit build again.");
      return bytes;
    },
    listFonts: pdfFontFiles,
    readAsset: (path) => readPdfFile(new URL("assets/" + path, pdfRoot)),
  });
  return pdfServer;
}
`;
