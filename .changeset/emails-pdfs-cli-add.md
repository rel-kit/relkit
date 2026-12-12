---
"@relkit/cli": minor
"create-relkit": minor
---

Added (Labs): `relkit add email <name>` and `relkit add pdf <name>` create the descriptor in the selected service and the template under `src/templates/emails/` or `src/templates/pdfs/`. The first one installs the engine (`react` and `react-email`, or `react` and `takumi-pdf` 0.22.2, with `@types/react`) and adds `"jsx": "react-jsx"`, `src/templates/**/*.tsx` and `.relkit/generated/template-checks.ts` to `tsconfig.json`; a `react` the project has keeps its version. `relkit add email <name> --provider resend|usesend|ses` also adds `providers.email` and the adapter's package and variables. `relkit add pdf-block <name>` copies a pdfcn block into `src/templates/pdfs/blocks/` at the revision recorded beside the `takumi-pdf` pin, and fails with `RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE` when the registry cannot be read. The editor plugin goes from a template name, and from the id in `TemplateProps<"<id>">`, to its file, and offers the registered templates for an unknown name.
