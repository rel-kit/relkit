# Docs notes

Docs updates this change needs. `apps/docs` is being rewritten in another session, so these are
recorded here instead of edited.

- New catalog code `RELKIT_EMAIL_LOCAL_OUTBOX` (packages/relkit/src/diagnostics/codes/app-config.ts):
  run `bun run --cwd apps/docs generate` to create its page, and list it beside
  `RELKIT_JOBS_SERVICE_SELECTED` in the `relkit check` and `relkit dev` CLI pages
  (`apps/docs/scripts/cli-details-runtime.ts` lists the job note's code).
- `RELKIT_APP_STORE_REQUIRED` now says an email needs an email entry in `providers` only in the
  production check; regenerate its page.
- `relkit check` now prints information lines (`RELKIT_EMAIL_LOCAL_OUTBOX`,
  `RELKIT_JOBS_SERVICE_SELECTED`) above `Checked …` when the check passes, not only warnings.
- The graph has two new node kinds, `email` and `pdf`, and two edge kinds, `uses-email` and
  `uses-pdf`; the graph reference page lists node and edge kinds.
- Functions and tasks accept `dependencies.emails` and `dependencies.pdfs` (the context client
  comes with task 4.6).
- New catalog codes in `packages/relkit/src/diagnostics/codes/templates.ts`:
  `RELKIT_EMAIL_TEMPLATE_MISSING`, `RELKIT_PDF_TEMPLATE_MISSING`, `RELKIT_TEMPLATE_SHARED_BY_NAME`,
  `RELKIT_TEMPLATES_FOLDER_TAKEN`, `RELKIT_TEMPLATE_TSCONFIG` and `RELKIT_TEMPLATE_EXAMPLES_MISSING`
  (the warning for a descriptor without examples; the specifications name no code for it). Run
  `bun run --cwd apps/docs generate` to create their pages.
- `src/templates` is a new root of the application: the layout and boundaries pages list it beside
  `src/services`, `src/routes` and `src/platform`, with its rule (imports only `src/templates` and
  `src/platform`; props by id with `TemplateProps<"<id>">`).
- Generated files: `.relkit/generated/template-checks.ts` (written when `tsconfig.json` lists it
  under `files`), and the context registry's `EmailTemplates`, `PdfTemplates`, `Emails` and `Pdfs`.
  The runtime manifest has a `templates` map of lazy loaders when the application has an email or
  a PDF.
- Graph `email` and `pdf` nodes carry `examples` as a list of `{ name, input }` in declared order,
  and the inspector graph API now returns `examples`, `template` and `size`.

## Section 4 (`relkit/emails` client)

- Error catalog: new codes in `packages/relkit/src/diagnostics/codes/emails.ts` need their generated
  pages (`apps/docs/scripts/generate-error-pages.ts`): `RELKIT_EMAIL_OPERATION_UNSUPPORTED`,
  `RELKIT_EMAIL_SENDER_MISSING`, `RELKIT_EMAIL_BATCH_REFUSED`, `RELKIT_EMAIL_ENGINE_NOT_LOADED`,
  `RELKIT_EMAIL_ENGINE_MISSING`, `RELKIT_DEV_SEND_EMAILS_NO_ENTRY`.
- CLI reference: `relkit dev --send-emails` (help model option and example added in
  `packages/cli/src/cli-help-model.ts`); regenerate the CLI reference.
- Emails pages: `context.emails.<name>` with `render`, `send`, `sendBatch`, `get`, `update`,
  `cancel`; sender order (call, descriptor, adapter `from`, `EMAIL_FROM`); 30-second timeout, entry
  `timeout`, no retry; declared errors `emailSendFailed` and `emailOperationFailed` with `reason`,
  `status` and `retryable`; local outbox under `.relkit/state/emails` (newest 200 kept); components
  re-exported from `relkit/emails`; optional peers `react`, `react-dom`, `react-email`.
- API reference: new `relkit/emails/runtime` export (server use) and the `@experimental` exports of
  `relkit/emails` (components, errors, `EmailClientFor`, `EmailClients`, runtime error classes).

## Section 5 (adapters, so far `@relkit/resend` and `@relkit/usesend`)

- Integration pages for `@relkit/resend` and `@relkit/usesend`: factory, variables
  (`RESEND_API_KEY`; `USESEND_API_KEY`, `USESEND_URL`), options (`apiKey` as a secret binding only,
  `from`, `timeout`, and `url` for useSend with hosted default `https://app.usesend.com`), declared
  capabilities (schedule, update, cancel, status, idempotency, batch of 100), and that useSend drops
  `tags` and attachment content types.
- Testing page: `app.emails.sent()` on the test application, and the
  `@relkit/testing/emails-conformance` suite for adapter authors (cases, `drops`, how a case is
  reported not applicable).
- `relkit dev --send-emails`: without the flag the entry's variables are not required; with it, and
  under `relkit start`, a missing variable fails provider startup with `RELKIT_PROVIDER_ENV_MISSING`
  naming the variable and the entry.
- `RELKIT_EMAIL_ENGINE_MISSING` now also fails server startup, not only `relkit check` and `build`.
- Integration page for `@relkit/ses`: `ses()` with `region`, `credentials` (secret bindings,
  optional `sessionToken`), `from`, `timeout`, `configurationSet`; variables `SES_REGION`,
  `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY`; no AWS credential chain; `provider: { configurationSet }`
  per send; declares nothing beyond `send` (no schedule, batch, get, update or cancel); sandbox limits.
- CI: the `emails` suite of `scripts/runtime-features.sh` runs on Bun, Node 22 and Node 24.

## Pulled forward from 9.2 to pass CI (2026-12-12)

CI's docs build needs an authored page with tested examples for every public package. Short pages
now exist, each with `labs: true`: `docs/build/emails` (send, outbox, `--send-emails`, the adapter
capability table) and `docs/integrations/resend`, `usesend` and `ses`. Their examples are in
`apps/docs/examples/emails`. The sidebar has a new "Emails" group under "Digging deeper", after
Realtime. `relkit/pdfs` is kept out of the API reference (`UNBUILT_LABS_AREAS` in
`apps/docs/scripts/public-api-manifests.ts`) until section 6 builds its render; remove it from
that set with the PDF pages. Task 9.2 still owns the full pages: scheduling, batch, status,
`provider` options, failures and retries, testing, PDFs and the Inspector pages.

## Section 6: `relkit/pdfs` render (2026-12-12)

For 9.2, the PDF pages. `relkit/pdfs` and `relkit/pdfs/runtime` stay in `UNBUILT_LABS_AREAS` until
those pages exist; take `pdfs` out of that set then, and add `relkit/pdfs/runtime` to
`apps/docs/docgen.examples.json` beside `relkit/emails/runtime`.

- `context.pdfs.<name>.render(input)` under `dependencies.pdfs`: returns
  `{ bytes, filename, contentType: "application/pdf" }`, which goes into an email's `attachments`
  and into `context.buckets.<name>.put(pdf.filename, pdf.bytes, { contentType: pdf.contentType })`
  as it is. Each render is a `relkit.pdf.render` span with `relkit.pdf.id` and `relkit.pdf.size`.
- A template's optional `Footer` named export gets the same props on every page; `PageNumber` and
  `TotalPages` from `relkit/pdfs` work inside it. Wrap footer text in one element: a flex row drops
  the spaces between pieces.
- `takumi-pdf` is an optional peer at exactly `0.22.2`. `relkit check`, `relkit build` and server
  start fail with `RELKIT_PDF_ENGINE_MISSING` when a PDF exists and it is missing or another
  version, naming both versions. An application without a PDF needs neither it nor `react-email`.
- Fonts: Inter (OFL 1.1, regular and bold) ships with `relkit` and is the default; it is always
  passed, so no font of the machine is read. Application fonts go under `src/templates/pdfs/fonts/`
  (`.ttf`, `.otf`, `.woff`, `.woff2`) and are named by their family in `style.fontFamily` or a
  `font-[Family_Name]` class. An unknown family fails with `RELKIT_PDF_FONT_MISSING` listing the
  families; a character no font draws fails with `RELKIT_PDF_CHARACTER_UNCOVERED`.
- Images: `<img src>` takes a path under `src/templates/pdfs/` or a `data:` URL. A remote address,
  a path outside that folder, or a missing file fails with `RELKIT_PDF_IMAGE_UNAVAILABLE` and says
  which.
- `relkit build` copies Inter to `.relkit/build/pdfs/fonts/` and the non-source files of
  `src/templates/pdfs/` to `.relkit/build/pdfs/assets/`, keeps `takumi-pdf` outside the bundle and
  lists it at the pin in the build's `package.json`; the `relkit docker` image renders with them.
- Error pages for `RELKIT_PDF_ENGINE_MISSING`, `RELKIT_PDF_ENGINE_NOT_LOADED`,
  `RELKIT_PDF_FONT_MISSING`, `RELKIT_PDF_CHARACTER_UNCOVERED` and `RELKIT_PDF_IMAGE_UNAVAILABLE`.
- CI: the `pdfs` suite of `scripts/runtime-features.sh` runs on Bun, Node 22 and Node 24, and
  `tests/container/pdf-image.test.ts` renders in the Bun and Node images.

## From phase 7 (CLI and editor)

For 9.x, the add commands and the editor. `apps/docs/content/docs/api/cli.mdx` and
`api/cli/add.mdx` are regenerated; the prose pages are not.

- `relkit add email <name> [--service] [--template <name> | --share-template] [--provider resend|usesend|ses]`
  writes `emails/<name>.email.ts` (schema `{ name, url }`, one example, `id` set) in the service and
  `src/templates/emails/<name>.tsx` typed by `TemplateProps<"<id>">`. The first email adds
  `EMAIL_FROM=hello@example.com` to `.env.example`.
- `relkit add pdf <name> [--service] [--template <name> | --share-template]` does the same with `size: "a4"`,
  a `filename` function and `src/templates/pdfs/<name>.tsx` with a `Footer`.
- A taken template name stops the command with `RELKIT_ADD_COLLISION`: pass `--share-template` to
  render with that file, or `--template <name>` for a new one. Interactive runs ask. A flat-layout
  `src/templates/service.ts` stops it with `RELKIT_TEMPLATES_FOLDER_TAKEN`.
- The first email installs `react`, `react-dom`, `react-email` and `@types/react`; the first PDF
  installs `react`, `takumi-pdf` at the pin and `@types/react`. Packages already there keep their
  version; a `react` outside `^18.0.0 || ^19.0.0` stops the command naming both versions. The same
  add makes the three `tsconfig.json` edits (jsx, `src/templates/**/*.tsx`, `template-checks.ts`),
  keeping comments. A failed install or check rolls back everything.
- `--provider` adds `providers.email`, its package and its variables when the app has no email
  entry; with one, nothing changes and the result names the entry used; without the flag the
  result says emails stay in the local outbox. An unknown value (`mailgun`) fails before any write,
  lists `resend, usesend, ses` and links the author-an-email-adapter guide. Results now print a
  "Notes" section for these lines.
- `relkit add pdf-block <name> [--overwrite]` copies `@pdfcn/takumi/<name>` and the items it needs,
  read at the pdfcn commit recorded with the `takumi-pdf` pin, into `src/templates/pdfs/blocks/`,
  rewriting imports to relative `.js` paths. It lists the files before writing, refuses to replace
  existing ones without `--overwrite` (interactive runs ask), and installs `qrcode` and
  `@types/qrcode` for blocks that list it. The files are the developer's. Placement also: names
  `sans-serif`/`serif`/`monospace` instead of Helvetica/Times-Roman/Courier (they render with Inter
  until the app adds fonts), replaces pdfcn's `/favicon.png` sample logo with a blank `data:` image,
  and starts each file with `// @ts-nocheck` because pdfcn does not compile under
  `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`. Offered blocks: the 20 takumi
  `registry:block` items (invoice-minimal, invoice-classic, …, work-order).
- New code `RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE` (catalog entry added in `codes/cli.ts`; its error
  page is generated once `generate` runs past the missing `RELKIT_INSPECTOR_EMAIL_SEND_UNCONFIRMED`
  entry from phase 8).
- Editor plugin (`@relkit/cli/editor`): go-to-definition from `template: "<name>"`, and from the
  `id` of a descriptor without `template`, to the template file; from the id in
  `TemplateProps<"<id>">` to the descriptor's `id`; a quick fix per registered template for an
  unknown `template` name, closest first. Diagnostics are unchanged; `tsc` reports the errors
  without it.

## Phase 8 (Inspector)

- Inspector API reference (`docs/api/inspector-protocol.mdx`) is regenerated with nine new rows:
  `POST /actions/emails/:id/render`, `POST /actions/emails/:id/send`, `POST /actions/pdfs/:id/render`,
  `GET /emails`, `GET /emails/:id`, `GET /pdfs`, `GET /pdfs/:id`,
  `GET /runtime/emails/:id/destination` and `GET /runtime/emails/outbox`.
- New code `RELKIT_INSPECTOR_EMAIL_SEND_UNCONFIRMED` (428): `email.send` without `confirmed: true`.
  Its catalog entry is in `codes/inspector.ts`; its error page and errors index row appear once
  `bun --cwd apps/docs run generate` runs.
- Action bodies: `email.send` takes `to` (one address) and `confirmed: true`; `pdf.render` takes an
  optional `size` (`a4` or `letter`) for a preview at another page size, and `download: true` to get
  the bytes of a PDF above `maxPreviewBytes`. Email and PDF previews larger than `maxPreviewBytes`
  (default 1 MiB) return their size without their content.
- Inspector guide pages: Emails and PDFs under Runtime. The email page has an example picker, the
  input form, a sandboxed preview (HTML, Plain text, Source), a Light/Dark toggle that pins the
  email's `prefers-color-scheme` queries, a colour inversion emulation with the Gmail and Outlook
  limit, widths 375, 600 and Full plus a drag handle, Send test (entry when its variables are set,
  the local outbox otherwise, named in the dialog) and the Outbox tab. The PDF page has page count,
  file size, A4/Letter presets (another size is labelled as a preview the app does not produce),
  Theme (sets the input's `theme` field when it has one), Fit to width and Download. Saving a
  template renders an open preview again on the next generation.
- A test send through an entry is also kept in the local outbox, marked with the entry's key and
  as a test. An application started with `relkit start` has no outbox; the tab says why.
- Runtime manifest: `templates` gains `emails` and `pdfs` descriptor maps (apps with emails or
  PDFs), so the commerce example's generated `runtime.manifest.ts` changes on its next
  `relkit dev --prepare`/build. `relkit/engine` exports `missingEntryVariables(input, entry)`.
