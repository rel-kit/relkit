/** Codes the PDF client and the commands report for PDFs. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const pdfCodes = [
  {
    code: "RELKIT_PDF_ENGINE_MISSING",
    title: "The PDF engine is missing or not the supported version",
    happened:
      "The application defines a PDF, and `takumi-pdf` does not resolve from the project or is not the one version RelKit supports. RelKit renders PDFs with that exact version, because the engine is before 1.0 and changes between releases, so no PDF can render. The message names the installed version, if any, and the supported one.",
    fix: "Install the supported version the message names with the project's package manager; the message gives the command for the lockfile it found.",
  },
  {
    code: "RELKIT_PDF_ENGINE_NOT_LOADED",
    title: "A PDF component rendered outside RelKit",
    happened:
      "`PageNumber` or `TotalPages` from `relkit/pdfs` rendered before RelKit loaded the PDF engine. They load it lazily so that importing `relkit/pdfs` loads nothing of the engine; RelKit loads it before it renders a template.",
    fix: "Render templates through the PDF client, `context.pdfs.<name>.render(input)`, or preview them in the Inspector.",
  },
  {
    code: "RELKIT_PDF_FONT_MISSING",
    title: "A PDF names a font family no file provides",
    happened:
      "A PDF template named a font family with CSS, in `fontFamily` or a `font-[Name]` class, and neither the default font, Inter, nor a file under `src/templates/pdfs/fonts/` provides it. RelKit reads no font of the machine, so the text would come out in another font. Nothing rendered. The message names the family and the families there are.",
    fix: "Add a font file of the family under `src/templates/pdfs/fonts/`, or name one of the families the message lists.",
  },
  {
    code: "RELKIT_PDF_CHARACTER_UNCOVERED",
    title: "A PDF has characters no font draws",
    happened:
      "The text of a PDF holds characters, such as Chinese or Arabic, that neither Inter nor a font under `src/templates/pdfs/fonts/` draws. Nothing rendered. The message names the characters and their code points.",
    fix: "Add a font file that draws the characters under `src/templates/pdfs/fonts/`, and name its family in the template.",
  },
  {
    code: "RELKIT_PDF_IMAGE_UNAVAILABLE",
    title: "A PDF draws an image RelKit cannot read",
    happened:
      "A PDF template has an `<img>` whose `src` is a remote address, a path outside `src/templates/pdfs/`, or a path where no file is. RelKit draws images from files of the project and from `data:` URLs only, and it does not fetch addresses, so a render is the same everywhere. Nothing rendered.",
    fix: "Put the image under `src/templates/pdfs/` and give its path from there, such as `images/logo.png`, or pass its bytes in the input as a `data:` URL.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
