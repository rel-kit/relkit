# Add emails and PDFs

## Why

A RelKit application has no way to send an email or produce a PDF. An application that sends a receipt today
picks a template library, a provider SDK and a place for the files on its own, and nothing of it reaches the
graph, `relkit check`, the tests or the Inspector. Both are things almost every backend needs, and both fit
the model RelKit already has for buckets, cache and jobs: a descriptor that is data, a provider entry chosen
by `connection`, a client on the handler context, a local implementation for development and a page in the
Inspector.

The research behind this change read `rel-kit/relkit` at commit `837a27d` ("release RelKit 1.0.0") and the
libraries' current documentation. It found that the 1.0 code already decides most of the design:

- `defineApp` takes named entries under `providers`, and the adapter's capability decides what an entry
  serves. An email provider is one more capability, not a new `defineApp` key.
- The compiler finds descriptors by their `define*` call and file suffix, and writes a context registry and
  type checks into `.relkit/generated`. Two new descriptor kinds and their templates use the same path.
- `defineService` has no `buckets` or `cache` member; handlers reach those through `dependencies`. Emails and
  PDFs do the same, so `service.ts` does not change.
- `@relkit/s3` depends only on `relkit` and signs requests itself. Email adapters call the provider's HTTP API
  with `fetch` and bring no SDK.
- The Inspector already has a schema-driven form, a theme store, a confirmation dialog and a PDF viewer for
  buckets.

It also found one thing the first idea had wrong: pdfcn is not built on react-pdf. It is built on Takumi and
Forme, so "react-pdf with pdfcn" does not exist and the PDF engine had to be chosen first.

Nothing in the research was run. No library was installed or rendered on Bun 1.3.10 or Node 22, so every
"works on" statement is the library's own claim until the spike in phase 1 confirms it.

## What Changes

- **A new descriptor, `defineEmail`, from `relkit/emails`.** It carries `id`, `input` (a Standard Schema),
  `subject`, `from`, `replyTo`, `examples`, `connection` and `template`. The descriptor is a plain `.ts` file
  and holds no JSX.
- **A new descriptor, `definePdf`, from `relkit/pdfs`.** It carries `id`, `input`, `size`, `filename`,
  `examples` and `template`. A PDF's theme is an input field named `theme`, not a second `render` argument.
- **Templates are `.tsx` files found by name.** `emails/<name>.email.ts` uses
  `src/templates/emails/<name>.tsx`, and `pdfs/<name>.pdf.ts` uses `src/templates/pdfs/<name>.tsx`, in every
  application layout. `template` is an optional string for the case where the name differs. A template name
  is unique in the application, and only a file directly in one of the two folders is a template. Shared
  layout and brand pieces live in subfolders (`src/templates/emails/components/`,
  `src/templates/pdfs/blocks/`) and are ordinary imports; nothing of this change goes into `src/platform`.
  A template types its props by the descriptor's id, `TemplateProps<"orders.receipt">`, and imports no file
  of a service. `relkit check` warns when two descriptors reach one template by file name without asking
  to.
- **The compiler turns the name into an import.** It resolves the file, registers the template names and
  the descriptor ids in the generated context registry so `template` and `TemplateProps` autocomplete and a
  typo is a type error, asserts the template's props
  against the descriptor's input in a generated `template-checks.ts`, and puts a lazy import in the runtime
  manifest so `relkit check` and the graph never load React.
- **Email engine: React Email 6, hidden behind `relkit/emails`.** Application code imports components and
  `defineEmail` from RelKit only. Every email goes out with an HTML part and a text part.
- **PDF engine: Takumi (`takumi-pdf`) with the `@pdfcn/takumi` components**, pinned exactly because it is
  pre-1.0. HTML elements and Tailwind, the same authoring model as emails. react-pdf and Forme are recorded
  in the design as the alternatives that were not chosen. A render uses only fonts given to it as files, and
  a build carries them, so a PDF is the same in development and in the image.
- **Email providers go in the existing `providers` map**: `providers: { email: resend() }`. One new
  capability, `email`. Three adapters ship, each calling its provider with `fetch`: `@relkit/resend`,
  `@relkit/usesend` and `@relkit/ses` (Amazon SES, signed by the package itself, with no AWS SDK). An entry
  reads its variables by the plain name under any key, and every variable has an option
  (`resend({ apiKey })`), so an application can declare two entries of one adapter.
- **One base contract for every email adapter**, published from `relkit/emails/provider`. `send` is
  required; `sendBatch`, `get`, `update` and `cancel` are optional, and an adapter switches each on with a
  capability it declares as data. RelKit keeps validation, rendering, the span and error mapping, so an
  adapter is only the provider's calls. The client a handler gets has exactly the operations its adapter
  declares: one the adapter lacks is a type error whose text names the entry, the adapter and the missing
  capability.
- **Four more providers are prepared, not built**: Postmark, SendGrid, Mailgun and Brevo. Each gets
  an adapter sheet with its names, endpoints, field mapping, capabilities and acceptance checks, so any
  contributor can build it later. An email provider starter and the guide "Author an email adapter" ship
  with this change.
- **A built-in local outbox.** `relkit dev` and `@relkit/testing` render and store every email under
  `.relkit/state` and send nothing, with or without an `email` entry. Real sending from development is asked
  for with `relkit dev --send-emails`. Tests read the outbox with `app.emails.sent()`. This is a stated
  exception to the 1.0 rule that no local provider stands in for a missing store.
- **`send` takes twelve options**: `to`, `input`, `attachments`, `idempotencyKey`, `cc`, `bcc`, `from`,
  `replyTo`, `headers`, `tags`, `scheduledAt` and `provider`. `scheduledAt` sends later where the adapter
  can schedule, and `idempotencyKey` is accepted where the provider deduplicates; each is a type error
  elsewhere. `provider` holds the selected adapter's own options, typed by that adapter, so a provider
  can extend the base without a change to RelKit. A failed send maps to one declared error that RelKit
  exports, `emailSendFailed`; a failed `get`, `update` or `cancel` maps to `emailOperationFailed`. Both say
  whether the provider answered, the network failed or the call timed out, and whether a retry can help.
  RelKit does not retry.
- **A public conformance suite for email adapters** in `@relkit/testing`, which the three adapters, the
  local outbox and the starter pass. It runs the cases of each optional operation only for an adapter that
  declares it.
- **Handlers reach both through `dependencies`.** `dependencies: { emails: { … }, pdfs: { … } }` gives
  `context.emails.x.send()`, `context.emails.x.render()` and `context.pdfs.x.render()`. A rendered PDF is a
  valid email attachment as is, and goes into a bucket with the existing client.
- **CLI.** `relkit add email <name>` and `relkit add pdf <name>` scaffold the descriptor and the template and,
  the first time, install the engine with `@types/react` and make three edits to `tsconfig.json`
  (`"jsx": "react-jsx"`, `src/templates/**/*.tsx`, and `template-checks.ts` under `files`). The pattern
  covers `src/templates` only, and a `react` the project already has keeps its version.
  `relkit add email <name> --provider resend|usesend|ses` also adds the `providers` entry; the values
  come from one table, so an adapter that ships later is one row.
  `relkit add pdf-block <name>` copies a pdfcn block into `src/templates/pdfs/blocks/`, at the registry
  revision the CLI records beside the Takumi pin.
- **Editor.** The `@relkit/cli/editor` TypeScript plugin adds go-to-definition on a template name and on the
  id in `TemplateProps`, and a quick fix for an unknown template name.
- **Inspector.** Two new pages under Runtime, Emails and PDFs: a schema-driven form, live preview, light and
  dark toggle, width or page-size presets, "Send test" and an outbox. Three bridge actions are added to the
  closed vocabulary: `email.render`, `email.send` and `pdf.render`.
- **Both features start in Labs**, as the maturity rule requires for a new descriptor kind and a new
  provider family.

No public API of a Core package is removed or changed in a breaking way. `relkit` gains three entries (`relkit/emails`,
`relkit/emails/provider`, `relkit/pdfs`) and three optional peer dependencies (`react`, `react-email`, `takumi-pdf`); an application
that uses neither feature installs none of them. One Core type gains a member: typing the client by the
adapter's capabilities reads literal data from the adapter's `behavior` value, and the spike (task 1.11)
found that `ApplicationDescriptor` keeps its entries only as names, so it gains an optional, type-only
member that carries the entries as authored. No provider protocol type changes.

Out of this change: background sending through a `queue()` on the application's job entry, an SMTP adapter,
delivery events from providers' webhooks, and writing a rendered PDF to a bucket from the Inspector. The
owner decided that none is planned for now. Building the four prepared adapters is also out: each ships
later against its sheet. So are a retry inside `send` and the AWS credential chain for `ses()`.

## Capabilities

### New Capabilities

- `email-delivery`: the `defineEmail` descriptor and its fields, the `relkit/emails` entry, email templates,
  the `send` and `render` client, the base adapter contract with its optional operations and capabilities,
  scheduling, batch, status, the `email` provider adapters, the local outbox and the test helper.
- `pdf-rendering`: the `definePdf` descriptor and its fields, the `relkit/pdfs` entry, PDF templates with
  their repeated footer, the `render` client and its result, the Takumi engine and the pdfcn blocks.

### Modified Capabilities

- `application-configuration`: `providers` holds email services under the capability `email`;
  `relkit dev` sends to the local outbox whatever the entry, and needs an entry's variables only with
  `--send-emails`; "A feature without its store fails the check" names the outbox as its one exception.
- `public-authoring`: `dependencies` gains `emails` and `pdfs`; `connection` in `defineEmail` is typed by the
  application's entries; email and PDF descriptors are plain TypeScript, find their template by name and are
  not members of `defineService`; a template names its descriptor by id; shared pieces live in subfolders of
  `src/templates`.
- `compiler-graph`: email and PDF descriptors are discovered by call and suffix; template names are resolved
  in `src/templates`, from files directly in the folder, registered with the descriptor ids, checked against
  the input and imported lazily by the manifest; `src/templates` is a root with its own boundary, whose files
  import nothing from a service, and cannot also be a flat-layout service once an email or a PDF exists; two
  descriptors that reach one template by file name get a warning; a project whose `tsconfig.json` lacks a
  template setting gets one coded diagnostic.
- `cli-scaffolding`: the add surface gains `email`, `pdf` and `pdf-block`; the first add installs the engine,
  keeps a `react` the project has and edits `tsconfig.json` for `src/templates` only, and the first email
  declares `EMAIL_FROM`; `--provider` adds the email entry
  from one table of shipped adapters; blocks come at a recorded revision.
- `provider-authoring-kit`: an email provider starter and an email adapter guide; the email conformance
  suite joins the public suites; the email adapter contract is public and Labs; each prepared adapter has a
  sheet and is not published before it is built.
- `development-inspector`: navigation gains Emails and PDFs; each page's panes, actions and stated limits
  become requirements; the action vocabulary gains `email.render`, `email.send` and `pdf.render`; the
  Inspector API returns the emails, the PDFs and the local outbox.
- `typescript-compatibility`: the optional editor plugin follows template names and descriptor ids; a project
  with templates type-checks them, and their props, with plain `tsc`, and takes no `.tsx` file outside
  `src/templates` into the backend's type-check.
- `package-distribution`: three email adapter packages, three new entries of `relkit`, and the engines as
  optional peers.

## Impact

- Packages: `relkit` (new `emails` and `pdfs` areas, the `email` provider capability, the local outbox in
  the local providers, the Inspector action types, the `relkit.labs` list), `@relkit/cli` (discovery,
  template resolution, the context registry, `template-checks.ts`, the manifest, three add commands, the
  editor plugin, new diagnostics), `@relkit/testing` (`app.emails.sent()` and the email conformance suite),
  `@relkit/inspector` (two pages).
- Contributor kit: `templates/email-provider-starter`, the guide "Author an email adapter", and four adapter
  sheets under `docs/specs/email-adapters/`.
- Application layout: a new root, `src/templates/`, with `emails/` and `pdfs/` inside it, and the shared
  pieces, pdfcn blocks and fonts in subfolders of those two. `src/platform` is unchanged. Client code, such as
  the `web/` folder of the fullstack template, stays outside `src`, so this root does not move when web
  pages or mobile screens are added.
- New packages under `integrations/packages`: `@relkit/resend`, `@relkit/usesend`, `@relkit/ses`.
- Root catalog: `react`, `react-email` and `takumi-pdf` as optional peers, `takumi-pdf` at an exact version.
- Generated projects: `tsconfig.json` gains `"jsx": "react-jsx"`, `src/templates/**/*.tsx` and `template-checks.ts`
  under `files`, and the project gains `@types/react`, when the first email or PDF is added. No template
  changes for a project that adds neither.
- `relkit dev`: a new flag, `--send-emails`. Without it no email leaves the machine.
- Samples: `examples/commerce` gains the receipt email and the invoice PDF of the design.
- Documentation: pages for emails, PDFs and the three adapters with Labs badges, the maturity table, the
  error catalog, the CLI reference and the Inspector API reference.
- Tests that state today's tiers and surfaces: `tests/unit/maturity.test.ts` and the Inspector navigation
  and action tests.
