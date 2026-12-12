/** Codes `relkit check` reports for email and PDF templates under `src/templates`. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const templateCodes = [
  {
    code: "RELKIT_EMAIL_TEMPLATE_MISSING",
    title: "An email has no template file",
    happened:
      "An email descriptor renders with `src/templates/emails/<name>.tsx`, where `<name>` is its `template` or else its file name without `.email.ts`, and no file is at that path. Only a file directly in `src/templates/emails/` is a template: a file in a subfolder, in a service or in `src/platform` is not found.",
    fix: "Create the file at the path the message names, or set `template` on the descriptor to the name of a template that exists.",
  },
  {
    code: "RELKIT_PDF_TEMPLATE_MISSING",
    title: "A PDF has no template file",
    happened:
      "A PDF descriptor renders with `src/templates/pdfs/<name>.tsx`, where `<name>` is its `template` or else its file name without `.pdf.ts`, and no file is at that path. Only a file directly in `src/templates/pdfs/` is a template: a file in a subfolder, in a service or in `src/platform` is not found.",
    fix: "Create the file at the path the message names, or set `template` on the descriptor to the name of a template that exists.",
  },
  {
    code: "RELKIT_TEMPLATE_SHARED_BY_NAME",
    title: "Two descriptors share a template by file name",
    happened:
      "Two or more emails, or two or more PDFs, have the same file name and none of them sets `template`, so they render with one template. `relkit check` still passes; this warning asks whether the sharing is meant.",
    fix: 'If they share on purpose, set `template` on each of them, such as `template: "invoice"`. If not, rename one descriptor file or point it at its own template.',
  },
  {
    code: "RELKIT_TEMPLATES_FOLDER_TAKEN",
    title: "A service already uses src/templates",
    happened:
      "The application uses the flat layout and has a service at `src/templates`, and it also defines an email or a PDF. Email and PDF templates live in `src/templates`, so that folder cannot also be a service.",
    fix: "Rename the service folder, or move to the grouped layout with `relkit migrate layout --write`, which moves services under `src/services` and frees `src/templates`.",
  },
  {
    code: "RELKIT_TEMPLATE_TSCONFIG",
    title: "tsconfig.json lacks the settings templates need",
    happened:
      'The application defines an email or a PDF, and its `tsconfig.json` lacks one or more of the settings templates need: `"jsx": "react-jsx"`, its templates among the included files, and `.relkit/generated/template-checks.ts` under `files`. Without them the templates are not type-checked against their descriptors.',
    fix: 'Add each setting the message names: `"jsx": "react-jsx"` under `compilerOptions`, `src/templates/**/*.tsx` under `include`, and `.relkit/generated/template-checks.ts` under `files`.',
  },
  {
    code: "RELKIT_TEMPLATE_EXAMPLES_MISSING",
    title: "An email or a PDF has no examples",
    happened:
      "An email or a PDF declares no `examples`, so the inspector has no input to preview it with. `relkit check` still passes.",
    fix: 'Add `examples` to the descriptor: named inputs of its input type, such as `examples: { paid: { orderId: "ord_1" } }`. The first one loads by default.',
  },
] as const satisfies readonly DiagnosticCodeEntry[];
