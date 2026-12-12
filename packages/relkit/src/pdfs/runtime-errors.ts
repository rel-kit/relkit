/**
 * Coded errors of PDF rendering: the engine is missing or not the pinned version, a component
 * rendered outside RelKit, and what a template asks for that RelKit cannot draw: a font family no
 * file provides, a character no font draws, and an image that is remote or not a file of the
 * project. A render that fails with one of them produces no bytes.
 */

const docs = (code: string) =>
  `https://relkit.dev/docs/errors/${code.toLowerCase().replaceAll("_", "-")}`;

/** A coded error with the message, the next step and the docs link of `WRITING.md`. */
abstract class PdfCodedError extends Error {
  abstract readonly code: string;

  protected constructor(code: string, happened: string, next: string) {
    super(`${code}: ${happened}\n  next: ${next}\n  docs: ${docs(code)}`);
  }
}

/**
 * A server that has a PDF started without `takumi-pdf`, or with another version than the one
 * RelKit supports.
 * @example new PdfEngineMissingError("0.22.2", "0.21.0");
 * @experimental PDFs are Labs and can change in any release.
 */
export class PdfEngineMissingError extends PdfCodedError {
  override readonly name = "PdfEngineMissingError";
  readonly code = "RELKIT_PDF_ENGINE_MISSING" as const;

  constructor(
    readonly supported: string,
    readonly installed: string | undefined,
  ) {
    super(
      "RELKIT_PDF_ENGINE_MISSING",
      installed === undefined
        ? `The application defines a PDF and takumi-pdf is not installed; RelKit supports takumi-pdf ${supported}.`
        : `The application defines a PDF and takumi-pdf ${installed} is installed; RelKit supports takumi-pdf ${supported} only.`,
      `Install takumi-pdf@${supported} with the project's package manager, such as \`npm install takumi-pdf@${supported}\`, and start the server again.`,
    );
  }
}

/**
 * `PageNumber` or `TotalPages` rendered outside RelKit's `render`, which loads the engine first.
 * @example new PdfEngineNotLoadedError("PageNumber");
 * @experimental PDFs are Labs and can change in any release.
 */
export class PdfEngineNotLoadedError extends PdfCodedError {
  override readonly name = "PdfEngineNotLoadedError";
  readonly code = "RELKIT_PDF_ENGINE_NOT_LOADED" as const;

  constructor(component: string) {
    super(
      "RELKIT_PDF_ENGINE_NOT_LOADED",
      `The PDF component ${component} rendered before RelKit loaded the PDF engine.`,
      "Render templates with the PDF client, `context.pdfs.<name>.render(input)`, or preview them in the Inspector.",
    );
  }
}

/**
 * A template names a font family that neither the default font nor a file under
 * `src/templates/pdfs/fonts/` provides.
 * @example new PdfFontMissingError("orders.invoice", "Roboto", ["Inter"]);
 * @experimental PDFs are Labs and can change in any release.
 */
export class PdfFontMissingError extends PdfCodedError {
  override readonly name = "PdfFontMissingError";
  readonly code = "RELKIT_PDF_FONT_MISSING" as const;

  constructor(
    readonly pdf: string,
    readonly family: string,
    available: readonly string[],
  ) {
    super(
      "RELKIT_PDF_FONT_MISSING",
      `PDF ${pdf} names the font family "${family}", and no font file provides it. The families are: ${available.join(", ")}.`,
      `Add a font file of "${family}" under src/templates/pdfs/fonts/, or name one of the families above.`,
    );
  }
}

/**
 * The input holds characters that no font of the render draws.
 * @example new PdfCharacterUncoveredError("orders.invoice", "日 (U+65E5)");
 * @experimental PDFs are Labs and can change in any release.
 */
export class PdfCharacterUncoveredError extends PdfCodedError {
  override readonly name = "PdfCharacterUncoveredError";
  readonly code = "RELKIT_PDF_CHARACTER_UNCOVERED" as const;

  constructor(
    readonly pdf: string,
    readonly characters: string,
  ) {
    super(
      "RELKIT_PDF_CHARACTER_UNCOVERED",
      `PDF ${pdf} has characters that no font draws: ${characters}.`,
      "Add a font file that draws them under src/templates/pdfs/fonts/ and name its family in the template.",
    );
  }
}

/**
 * An `<img>` whose `src` is a remote address, or a path that is not a file under
 * `src/templates/pdfs/`.
 * @example new PdfImageUnavailableError("orders.invoice", "https://example.com/logo.png", "remote");
 * @experimental PDFs are Labs and can change in any release.
 */
export class PdfImageUnavailableError extends PdfCodedError {
  override readonly name = "PdfImageUnavailableError";
  readonly code = "RELKIT_PDF_IMAGE_UNAVAILABLE" as const;

  constructor(
    readonly pdf: string,
    readonly src: string,
    readonly reason: "remote" | "outside" | "missing",
  ) {
    const why = {
      remote: "is a remote address, which RelKit does not fetch",
      outside: "is outside src/templates/pdfs/",
      missing: "is not a file under src/templates/pdfs/",
    }[reason];
    super(
      "RELKIT_PDF_IMAGE_UNAVAILABLE",
      `PDF ${pdf} draws the image "${src}", which ${why}.`,
      "Put the image under src/templates/pdfs/ and give its path from there, such as images/logo.png, or pass its bytes in the input as a data: URL.",
    );
  }
}
