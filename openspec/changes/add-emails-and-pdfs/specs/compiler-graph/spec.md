## ADDED Requirements

### Requirement: Email and PDF descriptors are discovered by call and suffix

The compiler SHALL discover an email by its `defineEmail` call in a file with the suffix `.email.ts`, under
the category `emails`, and a PDF by its `definePdf` call in a file with the suffix `.pdf.ts`, under the
category `pdfs`. Each SHALL be a graph node with its id, service, source location, input schema, examples and
resolved template path, and each `dependencies.emails` or `dependencies.pdfs` declaration SHALL be a graph
edge. Discovery SHALL NOT execute a template.

#### Scenario: A receipt email is discovered

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` default-exports a `defineEmail` call
- **THEN** the graph has an email node `orders.receipt` owned by the `orders` service

#### Scenario: A function depends on a PDF

- **WHEN** a function declares `dependencies: { pdfs: { invoice } }`
- **THEN** the graph has an edge from the function to the PDF node

#### Scenario: A descriptor in a file without the suffix

- **WHEN** a `defineEmail` call is the default export of `emails/order-receipt.ts`
- **THEN** `relkit check` reports the convention warning that names the expected `.email.ts` suffix

### Requirement: Template names resolve in the application's templates folder

On `relkit dev`, `relkit check` and `relkit build`, the compiler SHALL resolve the template of
`emails/<name>.email.ts` to `src/templates/emails/<template ?? name>.tsx` and the template of
`pdfs/<name>.pdf.ts` to `src/templates/pdfs/<template ?? name>.tsx`, in the grouped and in the flat layout.
Only a file directly in one of the two folders SHALL be a template. The compiler SHALL NOT look in a
subfolder of them, in a service, in `src/platform` or anywhere else.

#### Scenario: A template is resolved by file name

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` has no `template`
- **THEN** its template is `src/templates/emails/order-receipt.tsx`

#### Scenario: A template is resolved by its option

- **WHEN** `src/services/orders/emails/order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** its template is `src/templates/emails/order-receipt.tsx`

#### Scenario: A flat-layout application

- **WHEN** `src/orders/emails/order-receipt.email.ts` belongs to the service at `src/orders/service.ts`
- **THEN** its template is `src/templates/emails/order-receipt.tsx`

#### Scenario: Two services use one name

- **WHEN** `orders` and `billing` each have `pdfs/invoice.pdf.ts` and neither sets `template`
- **THEN** both resolve to `src/templates/pdfs/invoice.tsx`, and each is checked against that template

### Requirement: A missing template is a coded error

A template file that does not exist at the resolved path SHALL be a coded error that names the descriptor and
the expected path: `RELKIT_EMAIL_TEMPLATE_MISSING` for an email and `RELKIT_PDF_TEMPLATE_MISSING` for a PDF.

#### Scenario: A template is missing

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` has no `template` and
  `src/templates/emails/order-receipt.tsx` does not exist
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING` and names that path

#### Scenario: No fallback to the platform folder

- **WHEN** `src/platform/templates/order-receipt.tsx` exists and `src/templates/emails/` has no file of that
  name
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING`

#### Scenario: A file in a subfolder is not a template

- **WHEN** the only `order-receipt.tsx` is at `src/templates/emails/components/order-receipt.tsx`
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING` and names
  `src/templates/emails/order-receipt.tsx`

#### Scenario: A template inside a service is not found

- **WHEN** the only `order-receipt.tsx` is at `src/services/orders/templates/emails/order-receipt.tsx`
- **THEN** `relkit check` fails with `RELKIT_EMAIL_TEMPLATE_MISSING` and names
  `src/templates/emails/order-receipt.tsx`

#### Scenario: A PDF template is missing

- **WHEN** `src/services/orders/pdfs/invoice.pdf.ts` has no matching `src/templates/pdfs/invoice.tsx`
- **THEN** `relkit check` fails with `RELKIT_PDF_TEMPLATE_MISSING` and names the expected path

### Requirement: Template names are registered in the context registry

The generated `context-registry.d.ts` SHALL declare the global interfaces `Relkit.EmailTemplates` and
`Relkit.PdfTemplates`, each with one key per template file directly in `src/templates/emails/` and
`src/templates/pdfs/`, and none for a file in a subfolder. The `template` option of `defineEmail` and
`definePdf` SHALL be typed by these keys, so a name autocompletes and a typo is a type error.

#### Scenario: The registry lists the names

- **WHEN** the application has `src/templates/emails/order-receipt.tsx` and `src/templates/pdfs/invoice.tsx`
- **THEN** the registry declares `"order-receipt": true` in `EmailTemplates` and `invoice: true` in
  `PdfTemplates`

#### Scenario: A shared piece has no name

- **WHEN** the application has `src/templates/emails/components/email-layout.tsx` and
  `src/templates/pdfs/blocks/invoice-minimal.tsx`
- **THEN** neither `email-layout` nor `invoice-minimal` is a key of the registry, and `template:
  "email-layout"` is a type error

#### Scenario: A registered name always resolves

- **WHEN** an email of any service sets `template` to a name in `EmailTemplates`
- **THEN** type-checking accepts it and the compiler resolves it

#### Scenario: A template is added while developing

- **WHEN** a developer saves a new `src/templates/emails/welcome.tsx` under `relkit dev`
- **THEN** the registry gains `welcome` and `template: "welcome"` type-checks

#### Scenario: Deterministic output

- **WHEN** the registry is generated twice from the same sources
- **THEN** both outputs are byte for byte the same, with names in sorted order

### Requirement: Descriptor ids are registered in the context registry

The generated `context-registry.d.ts` SHALL declare the global interfaces `Relkit.Emails` and `Relkit.Pdfs`,
each with one key per descriptor id of that kind, mapped to the type of the descriptor through a type-only
`import("…")` of its file. `TemplateProps` and `TemplateFor` of `relkit/emails` SHALL read `Relkit.Emails`,
and those of `relkit/pdfs` SHALL read `Relkit.Pdfs`, so a template names its descriptor by id and imports no
file of a service.

#### Scenario: The registry lists the ids

- **WHEN** the application has the email `orders.receipt` and the PDF `orders.invoice`
- **THEN** the registry declares `"orders.receipt"` in `Emails` and `"orders.invoice"` in `Pdfs`, each mapped
  to the type of its descriptor

#### Scenario: An id is added while developing

- **WHEN** a developer saves a new `emails/welcome.email.ts` with the id `accounts.welcome` under
  `relkit dev`
- **THEN** the registry gains `"accounts.welcome"` and `TemplateProps<"accounts.welcome">` type-checks

#### Scenario: Deterministic output

- **WHEN** the registry is generated twice from the same sources
- **THEN** both outputs are byte for byte the same, with ids in sorted order

### Requirement: An accidental shared template is a warning

`relkit check` SHALL warn with `RELKIT_TEMPLATE_SHARED_BY_NAME` when two or more descriptors of one kind
resolve to the same template and none of them sets `template`. The warning SHALL name the descriptors and
the template, and SHALL say to set `template` on the descriptors that share on purpose or to rename one
file. It SHALL NOT fail the check. A descriptor that reaches another's template through `template` SHALL get
no warning.

#### Scenario: Two services use one name

- **WHEN** `orders` and `billing` each have `pdfs/invoice.pdf.ts`, neither sets `template`, and both inputs
  fit `src/templates/pdfs/invoice.tsx`
- **THEN** `relkit check` passes with one `RELKIT_TEMPLATE_SHARED_BY_NAME` warning that names both
  descriptors and the template

#### Scenario: Sharing on purpose

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** `relkit check` reports no `RELKIT_TEMPLATE_SHARED_BY_NAME`

#### Scenario: The warning is answered

- **WHEN** both `invoice.pdf.ts` descriptors set `template: "invoice"`
- **THEN** `relkit check` reports no `RELKIT_TEMPLATE_SHARED_BY_NAME`

### Requirement: Each kind's assertion comes from its own entry

In `template-checks.ts`, the assertion of an email SHALL import `TemplateFor` from `relkit/emails` and the
assertion of a PDF from `relkit/pdfs`. The generator SHALL write the file whenever the project's
`tsconfig.json` lists it, empty when no descriptor is left.

#### Scenario: A project with PDFs only

- **WHEN** a project defines one PDF and no email
- **THEN** `template-checks.ts` imports nothing from `relkit/emails`, and `tsc --noEmit` passes without
  `react-email` installed

#### Scenario: The last descriptor is removed

- **WHEN** a project removes its only email and `tsconfig.json` still lists `template-checks.ts`
- **THEN** the generator writes an empty `template-checks.ts` and `tsc --noEmit` passes

### Requirement: Templates need their TypeScript settings

`relkit check` SHALL report `RELKIT_TEMPLATE_TSCONFIG` for an application with an email or a PDF whose
`tsconfig.json` lacks `"jsx": "react-jsx"`, does not include a template of the application, or lacks
`template-checks.ts` under `files`, and SHALL name each missing setting. It SHALL ask whether the template
files are among the files `tsconfig.json` includes and SHALL NOT require one pattern; for a template that is
not included, the message SHALL name the pattern `src/templates/**/*.tsx`.

#### Scenario: A template added by hand

- **WHEN** a developer writes a descriptor and a template without `relkit add` in a project whose
  `tsconfig.json` was never edited
- **THEN** `relkit check` reports `RELKIT_TEMPLATE_TSCONFIG` once and names the three settings

#### Scenario: The templates are included another way

- **WHEN** a project's `tsconfig.json` includes `src/**/*.tsx` and not `src/templates/**/*.tsx`, and has the
  other two settings
- **THEN** `relkit check` reports no `RELKIT_TEMPLATE_TSCONFIG`

### Requirement: `src/templates` cannot also be a service

`relkit check` SHALL fail with `RELKIT_TEMPLATES_FOLDER_TAKEN` for a flat-layout application that has a
service at `src/templates` and an email or a PDF. An application with that service and neither SHALL check
as before. `relkit migrate layout` SHALL leave `src/templates` in place and SHALL NOT edit a file in it.

#### Scenario: A service and an email

- **WHEN** a flat-layout application has `src/templates/service.ts` and `src/orders/emails/receipt.email.ts`
- **THEN** `relkit check` fails with `RELKIT_TEMPLATES_FOLDER_TAKEN` and names the service

#### Scenario: A service and no email or PDF

- **WHEN** a flat-layout application has `src/templates/service.ts` and neither an email nor a PDF
- **THEN** `relkit check` passes as it did before this change

#### Scenario: The layout is migrated

- **WHEN** `relkit migrate layout --write` runs on a flat-layout application whose template types its props
  with `TemplateProps<"orders.receipt">`
- **THEN** `src/templates` stays where it is, no file in it changes, the registry maps `"orders.receipt"` to
  the descriptor at its new path, and `relkit check` passes

### Requirement: Template props are checked against the descriptor's input

The generator SHALL write `.relkit/generated/template-checks.ts`, beside `route-module-checks.ts` and listed
under `files` in the project's `tsconfig.json`. For every descriptor it SHALL hold one assertion that the default export of
the resolved template satisfies `TemplateFor<"<id>">`, through a type-only import of the template. A
template whose props do not accept the input SHALL fail type-checking and `relkit check`, with a diagnostic
that names the descriptor and the template.

#### Scenario: The template expects a field the input lacks

- **WHEN** `src/templates/emails/order-receipt.tsx` requires a prop `trackingUrl` and the input of
  `order-receipt.email.ts` has none
- **THEN** `relkit check` fails and names the email, the template and `trackingUrl`

#### Scenario: Two descriptors on one template

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** `template-checks.ts` holds one assertion for each of the two descriptors against the same
  template

#### Scenario: Two services share a name with different inputs

- **WHEN** `orders` and `billing` each have `pdfs/invoice.pdf.ts`, and the input of `billing` lacks a field
  the template requires
- **THEN** `relkit check` fails for the `billing` descriptor and passes the `orders` one

#### Scenario: The registry cycle is accepted

- **WHEN** a descriptor's `template` is typed by the registry, the registry maps the descriptor's id to its
  type, and the template reads its props with `TemplateProps<"<id>">`
- **THEN** type-checking reports no circular reference error

### Requirement: The templates folder is a root with its own boundary

`src/templates` SHALL be a root of the application, beside `src/services`, `src/routes` and `src/platform`.
A file under it SHALL be allowed to import `src/platform` and other files under `src/templates`. It SHALL
NOT import a file of a service or of `src/routes`, as a value or as a type; the boundary error SHALL say
that a template types its props with `TemplateProps<"<id>">`.

#### Scenario: A template names its descriptor by id

- **WHEN** `src/templates/emails/order-receipt.tsx` types its props with `TemplateProps<"orders.receipt">`
  and imports nothing from `src/services`
- **THEN** `relkit check` reports no boundary error

#### Scenario: A template imports a service at run time

- **WHEN** a template has a value import from a file under `src/services`
- **THEN** `relkit check` reports the boundary error and names the import

#### Scenario: A template imports a descriptor as a type

- **WHEN** a template has
  `import type orderReceipt from "../../services/orders/emails/order-receipt.email.js"`
- **THEN** `relkit check` reports the boundary error, names the import and shows
  `TemplateProps<"orders.receipt">`

#### Scenario: A template imports a shared layout

- **WHEN** a template imports `EmailLayout` from `src/templates/emails/components/email-layout.tsx`
- **THEN** `relkit check` reports no boundary error

#### Scenario: Platform holds no template

- **WHEN** `relkit add email`, `relkit add pdf` and `relkit add pdf-block` have each run in an application
- **THEN** none of them wrote a file under `src/platform`

### Requirement: Templates are imported lazily by the manifest

The runtime manifest SHALL carry, for every email and PDF, a function that imports its resolved template
with a static path (`() => import("…/templates/emails/order-receipt.js")`). `relkit check`, graph
compilation and descriptor evaluation SHALL NOT load a template, `react`, `react-email` or `takumi-pdf`. The
production bundle SHALL follow the static path and include each template. No loader SHALL be added for
`.tsx`: the compiler and the Node TypeScript hooks handle it.

#### Scenario: Check loads no engine

- **WHEN** `relkit check` runs on an application with emails and PDFs
- **THEN** no module of `react`, `react-email` or `takumi-pdf` is loaded

#### Scenario: The first send loads the template

- **WHEN** a built server sends an email for the first time
- **THEN** it imports that email's template then, and a second send does not import it again

#### Scenario: The build includes templates

- **WHEN** `relkit build` runs on an application with an email
- **THEN** the build output contains the email's template, and `relkit start` renders it without the source
  tree
