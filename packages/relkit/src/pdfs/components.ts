/**
 * The page counters of the PDF engine, re-exported so a template imports them from `relkit/pdfs`
 * only. Each one renders the engine's own counter, which RelKit loads before a render, so
 * importing this module loads nothing of `takumi-pdf`. Their type brings the engine's `tw` prop
 * into the program.
 */
import type * as Engine from "takumi-pdf/primitives";
import { loadedPdfEngine } from "./engine.js";
import { PdfEngineNotLoadedError } from "./runtime-errors.js";

function counter<Name extends "PageNumber" | "TotalPages">(name: Name): (typeof Engine)[Name] {
  const component = (props?: Engine.CounterProps) => {
    const engine = loadedPdfEngine();
    if (engine === undefined) throw new PdfEngineNotLoadedError(name);
    return engine.primitives[name](props ?? {});
  };
  Object.defineProperty(component, "name", { value: name });
  return component as unknown as (typeof Engine)[Name];
}

/** The number of the page it lands on. Put it in the template's `Footer`.
 * @experimental PDFs are Labs and can change in any release. */
export const PageNumber: typeof Engine.PageNumber = counter("PageNumber");
/** The number of pages of the document. Put it in the template's `Footer`.
 * @experimental PDFs are Labs and can change in any release. */
export const TotalPages: typeof Engine.TotalPages = counter("TotalPages");
