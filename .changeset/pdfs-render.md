---
"@relkit/cli": minor
"relkit": minor
---

Added (Labs): `context.pdfs.<name>.render(input)` renders a PDF declared under `dependencies.pdfs` with `takumi-pdf` 0.22.2 and returns `{ bytes, filename, contentType }`, ready for an email attachment or a bucket. A template's `Footer` export repeats on every page with `PageNumber` and `TotalPages`. Inter is the default font; application fonts and images live under `src/templates/pdfs/`. `relkit check`, `relkit build` and server start report `RELKIT_PDF_ENGINE_MISSING` when `takumi-pdf` is missing or another version, and a render reports `RELKIT_PDF_FONT_MISSING`, `RELKIT_PDF_CHARACTER_UNCOVERED` and `RELKIT_PDF_IMAGE_UNAVAILABLE`. `relkit build` keeps `takumi-pdf` outside the bundle, lists it in the build's `package.json` and copies the fonts and images beside the server.
