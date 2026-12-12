/**
 * The client of one PDF, `context.pdfs.<name>`. Each render runs inside a span of the invocation
 * when the client serves a handler; the span names the PDF and its page size, and its status is
 * the outcome. It never records the input or the bytes.
 */
import type { DependencyBridge } from "../engine/dependencies.types.js";
import type { PdfBinding, PdfClientAny, RenderedPdf } from "./client.types.js";
import { renderPdf } from "./client-render.js";
import type { PdfDescriptorAny } from "./define-pdf.types.js";

/** What a render runs inside: the invocation's bridge, when there is an invocation. */
export interface PdfCallScope {
  readonly bridge?: DependencyBridge;
}

/**
 * Creates the client of one PDF.
 * @param descriptor - The PDF's descriptor.
 * @param binding - The template, fonts and image reader the server binds to it.
 * @param scope - The invocation's bridge, when the client serves a handler.
 * @returns A frozen client with `render`.
 * @example const client = createPdfClient(invoice, binding);
 * @experimental PDFs are Labs and can change in any release.
 */
export function createPdfClient(
  descriptor: PdfDescriptorAny,
  binding: PdfBinding,
  scope: PdfCallScope = {},
): PdfClientAny {
  const render = (input: unknown) => renderPdf(descriptor, input, binding);
  return Object.freeze({
    render: async (input: unknown): Promise<RenderedPdf> => {
      if (scope.bridge === undefined) return render(input);
      let failure: { readonly error: unknown } | undefined;
      try {
        return await scope.bridge.run(
          async () => {
            try {
              return await render(input);
            } catch (error) {
              failure = { error };
              throw error;
            }
          },
          {
            name: "relkit.pdf.render",
            kind: "internal",
            attributes: { "relkit.pdf.id": descriptor.id, "relkit.pdf.size": descriptor.size },
          },
        );
      } catch (error) {
        // The bridge records the failure on the span and wraps it; the caller gets the render's own.
        throw failure === undefined ? error : failure.error;
      }
    },
  });
}
