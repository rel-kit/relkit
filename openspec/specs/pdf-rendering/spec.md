# pdf-rendering Specification

## Purpose
Define how a RelKit application declares and renders PDFs: PDF descriptors rendered with takumi-pdf, the pdfcn block registry, fonts and coverage diagnostics, previews in the Inspector, and attaching PDFs to emails. PDFs are a Labs feature.

## Requirements

### Requirement: PDFs are Labs

`relkit/pdfs` SHALL be Labs. Its exports SHALL carry the `@experimental` tag, its documentation pages SHALL
carry the Labs badge, and the maturity table SHALL list it as Labs.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** the `pdfs` area of `relkit` is Labs and every one of its exported declarations carries
  `@experimental`

#### Scenario: A developer hovers `definePdf`

- **WHEN** a developer hovers `definePdf` in an editor
- **THEN** the hover states that the API is experimental and can change in any release

### Requirement: The `relkit/pdfs` entry

`relkit` SHALL publish the entry `relkit/pdfs`. It SHALL export `definePdf`, the types `TemplateProps` and
`TemplateFor`, and the components `PageNumber` and `TotalPages`. A project with PDFs and no emails SHALL need
nothing from `relkit/emails`.

#### Scenario: A project with PDFs only

- **WHEN** a project defines a PDF and no email, and `react-email` is not installed
- **THEN** it type-checks, checks and renders

#### Scenario: A template imports from RelKit only

- **WHEN** a template imports `PageNumber`, `TotalPages` and `TemplateProps` from `relkit/pdfs`
- **THEN** it type-checks and renders

### Requirement: The engine is Takumi, pinned exactly

PDFs SHALL be rendered with `takumi-pdf`, without a browser. `takumi-pdf` SHALL be an optional peer
dependency of `relkit` at one exact version, with no range, because the engine is pre-1.0. A different
installed version SHALL fail `relkit check`, `relkit build` and the server at start with a coded diagnostic
that names the supported version.

#### Scenario: An application without PDFs

- **WHEN** an application defines no PDF
- **THEN** it installs, checks, builds and starts without `takumi-pdf`

#### Scenario: Another version is installed

- **WHEN** an application defines a PDF and the installed `takumi-pdf` is not the pinned version
- **THEN** `relkit check` fails and names the installed version and the supported one

#### Scenario: A build keeps the engine external

- **WHEN** `relkit build` builds an application that defines a PDF, on Bun or on Node
- **THEN** `takumi-pdf` is left out of the server bundle, the build's `package.json` lists it at the pinned
  version, and the built server and the image `relkit docker` builds load its WASM from the installed package
  and render

#### Scenario: A render needs no browser

- **WHEN** a PDF is rendered on a machine with no browser installed
- **THEN** it renders

### Requirement: A PDF's fonts are files

A PDF render SHALL use only font files: Inter (SIL Open Font License 1.1, regular and bold), shipped with
`relkit/pdfs` as the default, and the application's own under `src/templates/pdfs/fonts/`. It SHALL NOT
read a font of the machine or use one built into the engine. `relkit build` and the image `relkit docker`
builds SHALL carry the files, so one input gives the same pages everywhere.

#### Scenario: The same pages in the image

- **WHEN** one input is rendered under `relkit dev` and in the image `relkit docker` builds
- **THEN** both documents have the same page count and the same text on each page

#### Scenario: A machine without fonts

- **WHEN** a PDF is rendered on a machine with no font installed
- **THEN** the document's text is set in the default font

#### Scenario: A font of the application

- **WHEN** a font file is under `src/templates/pdfs/fonts/` and a template names it
- **THEN** the render uses it, and the server build carries the file

### Requirement: A template names fonts with CSS

RelKit SHALL register every file under `src/templates/pdfs/fonts/`, and a template SHALL name a font with
CSS (`font-family`, or the `font-[Name]` class) by its family; no engine API SHALL be needed to add or name a
font. A family no file provides, and a character no font draws, SHALL each fail the render with a coded
error that names the family or the characters.

#### Scenario: A family that no file provides

- **WHEN** a template names a font family that no file of the fonts folder or the default provides
- **THEN** the render fails with a coded error that names the family

#### Scenario: A character no font draws

- **WHEN** the input holds a character that neither the application's fonts nor the default draw
- **THEN** the render fails with a coded error that names the character

### Requirement: A PDF's images are files or bytes

A template SHALL show an image with a plain `<img>`. A `src` that is a path SHALL be read by RelKit from
`src/templates/pdfs/`, and `relkit build` and the image `relkit docker` builds SHALL carry the file. A `data:`
URL SHALL be drawn as it is. A remote address SHALL fail the render with a coded error, and no image SHALL
be dropped without a word.

#### Scenario: An image of the project

- **WHEN** a template has `<img src="images/logo.png" />` and the file is under `src/templates/pdfs/images/`
- **THEN** the PDF draws it under `relkit dev`, from the build and in the image

#### Scenario: A remote image

- **WHEN** a template has an `<img>` whose `src` is an `https://` address
- **THEN** the render fails with a coded error that names the address

### Requirement: `definePdf` is a plain TypeScript descriptor

`definePdf` SHALL return an immutable descriptor from a `.ts` file that contains no JSX and imports no
template. It SHALL accept `id`, `input`, `size`, `filename`, `examples` and `template`. It SHALL NOT accept
`connection`: a PDF has no provider. An unknown option SHALL be a type error on its key.

#### Scenario: A complete descriptor

- **WHEN** `src/services/orders/pdfs/invoice.pdf.ts` exports
  `definePdf({ id: "orders.invoice", input, size: "a4", filename, examples })` as its default
- **THEN** `relkit check` passes and the graph has a PDF node with the id `orders.invoice`

#### Scenario: An unknown option

- **WHEN** a descriptor sets `connection: "default"`
- **THEN** type-checking reports one error on `connection`

### Requirement: Input, page size and file name

`input` SHALL be a Standard Schema, as in `defineFunction`; its type SHALL be the props of the template,
the argument of `filename` when it is a function, and the argument of `render`. `size` SHALL name the page
size and SHALL accept at least `"a4"` and `"letter"`. `filename` SHALL accept a value or a function of the
input.

#### Scenario: A file name from the input

- **WHEN** `filename` is `({ orderId }) => \`invoice-${orderId}.pdf\`` and a PDF is rendered with
  `orderId: "ord_1042"`
- **THEN** the result's `filename` is `invoice-ord_1042.pdf`

#### Scenario: A page size

- **WHEN** a descriptor sets `size: "a4"`
- **THEN** every page of the rendered document is A4

### Requirement: The theme is an input field

A PDF's theme SHALL be a field of its input, not a second argument of `render`. A descriptor that wants a
theme SHALL declare a field named `theme` in its schema, and its template SHALL read it from its props. The
field SHALL be optional for a descriptor.

#### Scenario: A dark invoice

- **WHEN** the schema has `theme: z.enum(["light", "dark"]).default("light")` and a handler renders with
  `theme: "dark"`
- **THEN** the template receives `props.theme` as `"dark"`

#### Scenario: The default applies

- **WHEN** a handler renders without `theme`
- **THEN** the template receives `props.theme` as `"light"`

### Requirement: Examples are named, typed inputs

`examples` SHALL be an object whose keys name inputs of the descriptor's input type. The first example
SHALL load by default in the Inspector. `relkit check` SHALL warn for a PDF without examples, and SHALL fail
for an example that does not match the input.

#### Scenario: A PDF without examples

- **WHEN** `relkit check` runs on an application with a PDF that declares no `examples`
- **THEN** it prints a coded warning that names the PDF and exits with success

#### Scenario: An example that does not match

- **WHEN** an example omits a required field of the input
- **THEN** type-checking fails on that example

### Requirement: A template is a default-exported component of HTML elements

A PDF template SHALL be a `.tsx` file whose default export is a component built from HTML elements and
styled with the engine's Tailwind `tw` prop. `TemplateProps<"<id>">` SHALL be the input type of the PDF
with that id, read from `Relkit.Pdfs` of the generated registry, and the template SHALL import no file of a
service. An id no PDF has SHALL be a type error.

#### Scenario: A wrong prop

- **WHEN** a template declares `props: TemplateProps<"orders.invoice">`, reads `props.items`, and the input
  has `lines`
- **THEN** the editor and `tsc` report the error on `items`

#### Scenario: An unknown id

- **WHEN** a template declares `props: TemplateProps<"orders.invoise">` and no PDF has that id
- **THEN** type-checking reports one error on the id

#### Scenario: Tailwind classes

- **WHEN** a template writes `<h1 tw="text-2xl font-semibold">`
- **THEN** it type-checks under `"jsx": "react-jsx"` with the project's strict settings, and the heading
  renders with that size and weight

### Requirement: A footer repeats on every page

A template MAY export a component named `Footer` beside its default export. The footer SHALL receive the
same props as the template and SHALL repeat on every page. Inside it, `PageNumber` SHALL render the number
of the current page and `TotalPages` the number of pages of the document.

#### Scenario: Page numbers

- **WHEN** a template exports a `Footer` that renders `Page <PageNumber /> of <TotalPages />` and the
  document has two pages
- **THEN** the first page ends with `Page 1 of 2` and the second with `Page 2 of 2`

#### Scenario: No footer

- **WHEN** a template has only a default export
- **THEN** the document renders without a footer

### Requirement: Handlers render through the context

A function, task or job that declares a PDF under `dependencies.pdfs` SHALL reach its client at
`context.pdfs.<name>`. `render(input)` SHALL validate the input, render the template and return
`{ bytes, filename, contentType }`, with `contentType` set to `application/pdf`. A render SHALL record a
span that names the PDF and the outcome.

#### Scenario: An invoice is rendered

- **WHEN** a handler calls `context.pdfs.invoice.render({ orderId, lines })`
- **THEN** it receives the bytes of a PDF, its file name and `application/pdf`

#### Scenario: Invalid input at run time

- **WHEN** `render` receives an input that fails the schema
- **THEN** it fails with the validation issues and renders nothing

#### Scenario: An undeclared PDF

- **WHEN** a handler uses `context.pdfs.invoice` without declaring it under `dependencies.pdfs`
- **THEN** type-checking fails

### Requirement: A rendered PDF works with emails and buckets as is

The result of `render` SHALL be a valid email attachment without conversion, and its `filename`, `bytes`
and `contentType` SHALL be the arguments the existing bucket client takes.

#### Scenario: Attached to an email

- **WHEN** a handler passes the result in the `attachments` of an email's `send`
- **THEN** the email carries the PDF under its file name

#### Scenario: Stored in a bucket

- **WHEN** a handler calls
  `context.buckets.receipts.put(pdf.filename, pdf.bytes, { contentType: pdf.contentType })`
- **THEN** the object is stored with the content type `application/pdf`

### Requirement: pdfcn blocks are copied source

pdfcn components and document blocks for Takumi (`@pdfcn/takumi/*`) SHALL enter a project as copied source
files, through the shadcn registry, under `src/templates/pdfs/blocks/`, where any PDF template can import
them. A copied file SHALL NOT be a template with a name. Copied files SHALL be the developer's to edit;
RelKit SHALL NOT update or overwrite them, and upstream fixes SHALL NOT arrive on their own. pdfcn SHALL NOT
be a dependency of `relkit`.

#### Scenario: A block is imported by two templates

- **WHEN** `invoice-minimal` was added and two PDF templates import it from `src/templates/pdfs/blocks/`
- **THEN** both templates render with it, and `invoice-minimal` is not a registered template name

#### Scenario: A copied file was edited

- **WHEN** a developer edited a copied block and runs a RelKit upgrade
- **THEN** the file is unchanged
