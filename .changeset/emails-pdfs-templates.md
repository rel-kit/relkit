---
"@relkit/cli": minor
"relkit": minor
---

Added (Labs): an email or a PDF renders with `src/templates/emails/<name>.tsx` or `src/templates/pdfs/<name>.tsx`, named by its file or by `template`. `relkit check` reports `RELKIT_EMAIL_TEMPLATE_MISSING` and `RELKIT_PDF_TEMPLATE_MISSING` for a missing file, `RELKIT_TEMPLATE_TSCONFIG` for a `tsconfig.json` without the template settings, `RELKIT_TEMPLATES_FOLDER_TAKEN` for a flat-layout service at `src/templates`, and warns with `RELKIT_TEMPLATE_SHARED_BY_NAME` and `RELKIT_TEMPLATE_EXAMPLES_MISSING`. The context registry names every template and descriptor id, `.relkit/generated/template-checks.ts` checks each template against its descriptor's input, and the runtime manifest imports a template only when it is first used. A template may import only `src/templates` and `src/platform`. The graph and the inspector API list an email's or a PDF's examples in declared order.
