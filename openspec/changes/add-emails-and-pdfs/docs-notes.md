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
