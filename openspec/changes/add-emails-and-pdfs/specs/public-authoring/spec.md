## MODIFIED Requirements

### Requirement: Dependencies are declared once

A function SHALL declare everything it calls under `dependencies` — functions, databases, cache,
buckets, events, channels, tasks, jobs, agents, emails and PDFs — and SHALL reach each through
`ctx.<kind>.<name>`. The graph SHALL take its call edges from these declarations.

#### Scenario: Undeclared dependency

- **WHEN** a handler uses `ctx.cache.prices` without declaring `prices`
- **THEN** type-checking fails

#### Scenario: Event publication

- **WHEN** a function declares `orderCreated` under `dependencies.events`
- **THEN** it publishes through `ctx.events.orderCreated.publish(payload)` and the graph shows the
  publication edge

#### Scenario: An email and a PDF

- **WHEN** a function declares `dependencies: { emails: { orderReceipt }, pdfs: { invoice } }`
- **THEN** it sends through `ctx.emails.orderReceipt.send(options)`, renders through
  `ctx.pdfs.invoice.render(input)`, and the graph shows an edge from the function to each

### Requirement: Feature connections are typed by the application's entries

The generated context registry SHALL carry the entry names of the application per kind. `connection` in
`defineCache`, `defineBucket`, `defineChannel`, `defineEvent`, `defineEventFunction`, `defineJob`,
`defineDatabase` and `defineEmail`, and `model` and `state` in `defineAgent`, SHALL accept only the names
that can serve that feature. Where the registry carries no names, any string SHALL be accepted.

#### Scenario: Names are suggested

- **WHEN** a developer asks for suggestions inside the quotes of `connection` in a bucket of an application with two `storage` entries
- **THEN** the editor offers both keys

#### Scenario: A wrong name

- **WHEN** `connection` names an entry the application does not declare
- **THEN** type-checking reports one error on that property

#### Scenario: No registry

- **WHEN** a descriptor is defined where no generated registry declares names
- **THEN** any string is accepted as `connection`

#### Scenario: The database service takes a database entry

- **WHEN** an application declares `database: { default: postgres(), documents: mongo() }` and a
  `defineDatabase` sets `connection`
- **THEN** the editor offers `default` and `documents`, and a `cache` or `storage` key is a type error

#### Scenario: An email takes an email entry

- **WHEN** an application declares `providers: { default: inngest(), email: resend() }` and a `defineEmail`
  sets `connection`
- **THEN** the editor offers `email`, and `default` is a type error

## ADDED Requirements

### Requirement: Email and PDF descriptors are plain TypeScript data

`defineEmail` and `definePdf` descriptors SHALL be plain `.ts` files that hold no JSX and import no
template. The JSX SHALL live in `.tsx` files under `src/templates/emails/` and `src/templates/pdfs/`, in
every application layout. The two folders SHALL be separate, so an email and a PDF MAY share a name.

#### Scenario: A descriptor without JSX

- **WHEN** `emails/order-receipt.email.ts` imports only `defineEmail` and a schema library
- **THEN** it is a complete email descriptor, and evaluating it loads no template and no `react` module

#### Scenario: An email and a PDF share a name

- **WHEN** a service has `emails/invoice.email.ts` and `pdfs/invoice.pdf.ts`
- **THEN** the first uses `src/templates/emails/invoice.tsx` and the second `src/templates/pdfs/invoice.tsx`

### Requirement: A descriptor finds its template by name

A descriptor in `emails/<name>.email.ts` SHALL use `src/templates/emails/<name>.tsx`, and one in
`pdfs/<name>.pdf.ts` SHALL use `src/templates/pdfs/<name>.tsx`, with no import to write. `template` SHALL be
an optional string that names another template of the same kind, and SHALL accept only registered template
names where the registry carries them. A template name SHALL be unique in the application.

#### Scenario: No template option

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` sets no `template`
- **THEN** it renders with `src/templates/emails/order-receipt.tsx`

#### Scenario: A named template

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"`
- **THEN** it renders with `src/templates/emails/order-receipt.tsx`

#### Scenario: A misspelled name

- **WHEN** a descriptor sets `template: "order-reciept"` and no template has that name
- **THEN** type-checking reports one error on `template`, and the editor offers the registered names inside
  the quotes

#### Scenario: A template of another service's email

- **WHEN** an email of `billing` sets `template: "order-receipt"`, the template an email of `orders` uses
- **THEN** both emails render with `src/templates/emails/order-receipt.tsx`

### Requirement: Shared template pieces are ordinary imports

Layout and brand pieces that templates share SHALL live in a subfolder under `src/templates/`, by convention
`src/templates/emails/components/` for emails and `src/templates/pdfs/blocks/` for PDFs, and SHALL be
imported by templates like any module. They SHALL NOT be found by name and SHALL NOT appear in the template
registry. Nothing of an email or a PDF SHALL need a file under `src/platform`.

#### Scenario: A shared layout

- **WHEN** two templates import `EmailLayout` from `src/templates/emails/components/email-layout.tsx`
- **THEN** both render inside it, `relkit check` reports no boundary error, and `email-layout` is not a
  registered template name

### Requirement: A template names its descriptor by id

A template SHALL type its props with `TemplateProps<"<id>">`, where the id is that of the email or the PDF
it renders, and SHALL NOT import a file of a service. Where the registry carries the ids, the editor SHALL
offer them inside the quotes and an id no descriptor has SHALL be a type error.

#### Scenario: Props from the id

- **WHEN** `src/templates/emails/order-receipt.tsx` declares `props: TemplateProps<"orders.receipt">`
- **THEN** `props` has the input type of the email `orders.receipt`, and the file imports nothing from
  `src/services`

#### Scenario: A misspelled id

- **WHEN** a template declares `props: TemplateProps<"orders.reciept">` and no email has that id
- **THEN** type-checking reports one error on the id, and the editor offers the registered ids inside the
  quotes

#### Scenario: A service is moved

- **WHEN** the `orders` service moves to another folder and keeps its ids
- **THEN** no template changes

### Requirement: Emails and PDFs are not service members

`defineService` SHALL NOT accept emails or PDFs. Email and PDF descriptors SHALL be discovered by the
compiler and reached through `dependencies`, as buckets and caches are. Adding one SHALL NOT change
`service.ts`.

#### Scenario: An email is added to a service

- **WHEN** a developer adds `emails/order-receipt.email.ts` to the `orders` service
- **THEN** the email is part of the graph and `service.ts` is unchanged

#### Scenario: An email is listed on the service

- **WHEN** `defineService` receives `emails: { orderReceipt }`
- **THEN** type-checking reports one error on `emails`
