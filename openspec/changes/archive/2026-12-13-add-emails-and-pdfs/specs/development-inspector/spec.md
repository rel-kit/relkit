## MODIFIED Requirements

### Requirement: Complete inspector navigation

The inspector SHALL provide overview, graph, routes, middleware, functions, jobs, events/listeners, buckets, cache, emails, PDFs, tools, agents, requests, logs, traces, environment metadata, diagnostics, and API reference list/detail destinations. Emails and PDFs SHALL be entries under Runtime.

#### Scenario: Full fixture is inspected

- **WHEN** the deterministic commerce example is active
- **THEN** every required navigation destination renders its matching graph/API data, the active graph hash is visible, and the API reference represents the same generation

#### Scenario: Emails and PDFs are listed from the graph

- **WHEN** the commerce example defines the email `orders.receipt` and the PDF `orders.invoice`
- **THEN** the Emails page lists `orders.receipt`, the PDFs page lists `orders.invoice`, and each row opens a
  detail page with an input pane, a preview pane and actions

## ADDED Requirements

### Requirement: Email and PDF input pane

The detail page of an email or a PDF SHALL show a form built by `SchemaForm` from the descriptor's `input`
and a picker of the descriptor's examples, with the first example loaded. The preview SHALL re-render on
every change of the form. The page SHALL link to the descriptor and to the resolved template file.

#### Scenario: The first example loads

- **WHEN** a developer opens an email with the examples `paid` and `refunded`
- **THEN** the form holds the values of `paid` and the preview shows the email rendered with them

#### Scenario: An input changes

- **WHEN** a developer edits a field of the form
- **THEN** the preview shows the new render

#### Scenario: Source links

- **WHEN** a developer opens the detail page of `orders.receipt`
- **THEN** it links to `emails/order-receipt.email.ts` of its service and to
  `src/templates/emails/order-receipt.tsx`

#### Scenario: No examples

- **WHEN** a descriptor declares no examples
- **THEN** the form is empty, and the page says that the descriptor has no examples to preview

### Requirement: Email preview pane

An email's preview SHALL show the rendered HTML in a sandboxed `iframe` set through `srcdoc`, with tabs for
HTML, plain text and source, and the subject, the sender and the size above it. It SHALL offer width presets
of 375, 600 and full, and a drag handle.

#### Scenario: The three tabs

- **WHEN** a developer switches between the tabs
- **THEN** they see the rendered email, its text part and its HTML source, all from the same render

#### Scenario: A narrow client

- **WHEN** a developer selects the 375 preset
- **THEN** the preview frame is 375 pixels wide and the email reflows

#### Scenario: The preview cannot run scripts

- **WHEN** a template's HTML contains a script
- **THEN** the script does not run in the preview frame

### Requirement: Email light and dark preview

An email's light and dark toggle SHALL set the preview frame's colour scheme and add an inversion emulation,
labelled as an emulation. The page SHALL state that the dark preview shows what a client that honours
`prefers-color-scheme` or inverts colours would do, and that it cannot promise what Gmail or Outlook render.

#### Scenario: The dark preview is labelled

- **WHEN** a developer switches an email preview to dark
- **THEN** the frame uses the dark colour scheme, and the page shows that the result is an emulation and
  names what it cannot promise

### Requirement: Email test send and outbox

An email's page SHALL offer **Send test**, which takes a recipient, asks for confirmation and sends through
the configured entry when its variables are set, or to the local outbox otherwise; the dialog SHALL name
which. An **Outbox** tab SHALL list each email the local outbox holds with its rendered body, its status
and, when scheduled, its time. A test sent through an entry SHALL also be stored there, marked with the
entry's key.

#### Scenario: A test is sent

- **WHEN** a developer enters a recipient, chooses Send test and confirms
- **THEN** the email is sent through the entry the email selects, and the Outbox tab lists it with its
  rendered body and the entry's key

#### Scenario: An entry without its variables

- **WHEN** the application has `email: resend()`, `RESEND_API_KEY` is not set and a developer opens Send
  test
- **THEN** the dialog says the test goes to the local outbox and names the variable

#### Scenario: An email a handler sent in development

- **WHEN** a handler sends an email under `relkit dev` in an application with an email entry
- **THEN** the Outbox tab lists it, because development sends to the local outbox

#### Scenario: No entry is configured

- **WHEN** the application has no email entry and a developer confirms a test send
- **THEN** the email is stored in the outbox and nothing leaves the machine

#### Scenario: A test is cancelled

- **WHEN** a developer dismisses the confirmation dialog
- **THEN** nothing is sent

#### Scenario: A scheduled email in the outbox

- **WHEN** a handler schedules an email and later cancels it, with no email entry
- **THEN** the Outbox tab lists it first as `scheduled` with its time and then as `canceled`

### Requirement: PDF preview pane

A PDF's preview SHALL show the rendered bytes in the existing `<object>` blob viewer, with the page count and
the file size. It SHALL offer fit-to-width zoom and page-size presets of A4 and Letter. A preset other than
the descriptor's `size` SHALL be a preview override, labelled as a size the application does not produce.
The page SHALL state that a PDF has a fixed page: the viewer scales and the page size can change, and the
content does not reflow like HTML.

#### Scenario: A page size is chosen

- **WHEN** a developer selects the Letter preset for a descriptor whose `size` is `a4`
- **THEN** the document re-renders with Letter pages, the page count updates, and the page says the
  application renders A4

#### Scenario: The viewer is resized

- **WHEN** a developer narrows the PDF preview
- **THEN** the page scales to fit, and the page shows that the content does not reflow

### Requirement: PDF light and dark preview

When a PDF's input schema has a field named `theme`, the light and dark toggle SHALL set that field and
re-render. Otherwise the toggle SHALL change only the viewer chrome.

#### Scenario: The toggle drives the theme field

- **WHEN** the schema has `theme` and a developer switches to dark
- **THEN** the form's `theme` becomes `dark` and the document re-renders with it

#### Scenario: No theme field

- **WHEN** the schema has no `theme` and a developer switches to dark
- **THEN** the viewer chrome changes and the document is not rendered again

### Requirement: PDF actions

A PDF's page SHALL offer **Download**, which saves the rendered bytes under the descriptor's file name. The
Inspector SHALL NOT write to a bucket: the action vocabulary gains no bucket write action.

#### Scenario: A document is downloaded

- **WHEN** a developer chooses Download
- **THEN** the browser saves the rendered bytes under the descriptor's file name

#### Scenario: No bucket write

- **WHEN** a client sends `bucket.put` or `pdf.save`
- **THEN** the bridge refuses it as outside the vocabulary

### Requirement: Email and PDF bridge actions

The action vocabulary SHALL gain `email.render`, `email.send` and `pdf.render`, beside `function.invoke`,
through the existing authorized action API. Each action SHALL validate its input against the descriptor's
schema and SHALL appear in the action history. `pdf.render` SHALL accept an optional `size` for the
Inspector's presets; `render` of a handler's PDF client SHALL NOT.

#### Scenario: A size for a preview

- **WHEN** the Inspector sends `pdf.render` with `size: "letter"` for a descriptor whose `size` is `a4`
- **THEN** the returned document has Letter pages, and `context.pdfs.<name>.render(input)` still returns A4

#### Scenario: An invalid input

- **WHEN** `pdf.render` receives an input that fails the schema
- **THEN** the action fails with the validation issues and the form shows them on their fields

#### Scenario: An unknown action

- **WHEN** a client sends `email.delete`
- **THEN** the bridge refuses it as outside the vocabulary

#### Scenario: An action is recorded

- **WHEN** a developer sends a test email
- **THEN** the action history shows `email.send` with the email's id and its outcome

### Requirement: Previews are rendered by the application

`email.render` and `pdf.render` SHALL run in the application process, so a preview is what production
produces. A saved template SHALL re-render through the existing development reload. Previews SHALL respect
`maxPreviewBytes`.

#### Scenario: A template is saved

- **WHEN** a developer saves a change to a template while its detail page is open
- **THEN** the preview shows the new render without a manual refresh

#### Scenario: A preview above the limit

- **WHEN** a rendered PDF is larger than `maxPreviewBytes`
- **THEN** the page says the preview is too large, shows the size and still offers Download

### Requirement: Emails, PDFs and the outbox are read through the Inspector API

The Inspector API SHALL return the emails and the PDFs of the graph, each with its id, service, source file,
resolved template file, input schema and examples in declared order, and the emails the local outbox holds,
each with its status, its time and its rendered body. Both SHALL be read-only. In an application started
outside `relkit dev` the outbox SHALL be empty, with the reason.

#### Scenario: The list of emails

- **WHEN** the Emails page loads
- **THEN** the API returns each email with its template file and its examples in declared order

#### Scenario: The outbox is read

- **WHEN** the Outbox tab loads after a handler sent two emails under `relkit dev`
- **THEN** the API returns both, in send order, with their status and rendered body

#### Scenario: An application outside development

- **WHEN** the Outbox tab loads in an application started with `relkit start`
- **THEN** the API returns no email and the tab says the application has no local outbox

### Requirement: Test sends need the bridge and a confirmation

Where the bridge is disabled, which is the default in production, no `email.send` SHALL be accepted. Where
it is enabled, `email.send` SHALL be refused unless its input carries the confirmation the dialog gives, and
a refused action SHALL send and store nothing.

#### Scenario: A send without the confirmation

- **WHEN** a client sends `email.send` with a recipient and without the confirmation
- **THEN** it is refused with the reason, and nothing is sent or stored

#### Scenario: A send without the bridge

- **WHEN** `email.send` reaches an application whose bridge is not enabled
- **THEN** it is refused with the reason, and nothing is sent
