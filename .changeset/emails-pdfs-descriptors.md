---
"relkit": minor
---

Added (Labs): `defineEmail` in `relkit/emails` and `definePdf` in `relkit/pdfs` declare an email or a PDF with an input schema, and `TemplateProps<id>` types a template's props by the descriptor id. Functions and tasks list them under `dependencies.emails` and `dependencies.pdfs`. `relkit/emails/provider` holds the `EmailProvider` contract for email adapters, and `providers` accepts an entry that serves `email`, such as `providers: { email: resend() }`. The graph has `email` and `pdf` nodes and `uses-email` and `uses-pdf` edges.
