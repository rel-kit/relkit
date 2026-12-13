/**
 * What a RelKit server needs to render PDFs, published as `relkit/pdfs/runtime`: the client of
 * one PDF over its binding, the bindings of an application, and the engine loader. Applications
 * use `context.pdfs` instead.
 */
export { createPdfClient } from "./client.js";
export { renderPdf } from "./client-render.js";
export {
  ensurePdfEngine,
  loadPdfEngine,
  PDF_ENGINE_REQUIREMENTS,
  TAKUMI_PDF_VERSION,
} from "./engine.js";
export { PdfEngineMissingError } from "./runtime-errors.js";
export {
  createPdfBindings,
  DEFAULT_PDF_FONT,
  PDF_FONT_EXTENSIONS,
  type PdfServerOptions,
} from "./server-bindings.js";
export type * from "./client.types.js";
