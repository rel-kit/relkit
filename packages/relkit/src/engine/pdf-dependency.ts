/**
 * Builds `context.pdfs.<name>`: the client of the PDF a handler declared, over the binding the
 * server gives that PDF (its template, fonts and image reader). Each render is a span of the
 * invocation.
 */
import { createPdfClient } from "../pdfs/client.js";
import type { PdfBinding, PdfClientAny } from "../pdfs/client.types.js";
import type { PdfDescriptorAny } from "../pdfs/define-pdf.types.js";
import type { DependencyClientBuildOptions } from "./dependencies.types.js";
import { DependencyNotConfiguredError } from "./dependency-errors.js";

/**
 * Creates the client of one declared PDF.
 * @param name - The name the handler declared it under.
 * @param source - The PDF's binding, or undefined when the host bound none.
 * @param options - The invocation's declarations and bridge.
 * @returns The client; with no binding, `render` fails as not configured.
 */
export function createPdfDependencyClient(
  name: string,
  source: unknown,
  options: DependencyClientBuildOptions,
): PdfClientAny {
  const declaration = options.dependencies?.pdfs?.[name] as PdfDescriptorAny | undefined;
  if (declaration === undefined || !isBinding(source))
    return Object.freeze({
      render: () => Promise.reject(new DependencyNotConfiguredError("pdfs", name)),
    });
  return createPdfClient(
    declaration,
    source,
    options.bridge === undefined ? {} : { bridge: options.bridge },
  );
}

function isBinding(value: unknown): value is PdfBinding {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as PdfBinding).loadTemplate === "function" &&
    typeof (value as PdfBinding).fonts === "function" &&
    typeof (value as PdfBinding).engine === "function"
  );
}
