# email-delivery Specification

## Purpose
Define how a RelKit application authors, renders, previews and sends emails: React Email templates declared as descriptors, the email adapter contract with the Resend, useSend and Amazon SES adapters, the local development outbox, and the checks that keep sending safe. Emails are a Labs feature.

## Requirements

### Requirement: Emails are Labs

`relkit/emails`, `relkit/emails/provider`, the `email` provider capability, the local outbox,
`@relkit/resend`, `@relkit/usesend` and `@relkit/ses` SHALL be Labs. Their exports SHALL carry the `@experimental` tag, their documentation
pages SHALL carry the Labs badge, and the maturity table SHALL list them as Labs.

#### Scenario: The maturity check runs

- **WHEN** `scripts/maturity.ts` runs
- **THEN** the `emails` area of `relkit` and the three adapter packages are Labs, and every one of their
  exported declarations carries `@experimental`

#### Scenario: A developer hovers `defineEmail`

- **WHEN** a developer hovers `defineEmail` in an editor
- **THEN** the hover states that the API is experimental and can change in any release

### Requirement: The `relkit/emails` entry

`relkit` SHALL publish the entry `relkit/emails`. It SHALL export `defineEmail`, the declared errors
`emailSendFailed` and `emailOperationFailed`, the types `TemplateProps` and `TemplateFor`, and the email components of the engine, including `Html`, `Head`, `Body`, `Container`,
`Section`, `Heading`, `Text`, `Button`, `Preview` and `Tailwind`. Application code SHALL NOT need to import
`react-email`.

#### Scenario: A template imports from RelKit only

- **WHEN** a template imports `Button`, `Heading`, `Section`, `Text` and `TemplateProps` from `relkit/emails`
  and no module of `react-email`
- **THEN** it type-checks and renders

#### Scenario: A layout uses Tailwind

- **WHEN** a shared layout wraps its body in `Tailwind` from `relkit/emails` and its children use `className`
- **THEN** the rendered HTML carries the styles those classes describe

### Requirement: The engine is React Email 6 and stays behind RelKit

Emails SHALL be rendered with `react-email` at major version 6, from 6.11.20. `react`, `react-dom` and
`react-email` SHALL be optional peer dependencies of `relkit`, and the deprecated `@react-email/components` SHALL NOT be a dependency. No
RelKit module outside the `emails` area SHALL import the engine.

#### Scenario: An application without emails

- **WHEN** an application defines no email
- **THEN** it installs, checks, builds and starts without `react` and `react-email`

#### Scenario: The engine is missing

- **WHEN** an application defines an email and `react-email` is not installed
- **THEN** `relkit check` fails with a coded diagnostic that names the package and the command that installs it

### Requirement: `defineEmail` is a plain TypeScript descriptor

`defineEmail` SHALL return an immutable descriptor from a `.ts` file that contains no JSX and imports no
template. It SHALL accept `id`, `input`, `subject`, `from`, `replyTo`, `examples`, `connection` and
`template`. An unknown option SHALL be a type error on its key.

#### Scenario: A complete descriptor

- **WHEN** `src/services/orders/emails/order-receipt.email.ts` exports
  `defineEmail({ id: "orders.receipt", input, subject, examples })` as its default
- **THEN** `relkit check` passes and the graph has an email node with the id `orders.receipt`

#### Scenario: An unknown option

- **WHEN** a descriptor sets `tempalte: "order-receipt"`
- **THEN** type-checking reports one error on `tempalte`

### Requirement: The input is a Standard Schema that types everything else

`input` SHALL be a Standard Schema, as in `defineFunction`. Its type SHALL be the argument of `subject`,
`from` and `replyTo` when they are functions, the props of the template, the `input` of `send` and the
argument of `render`. The Inspector SHALL build its form from it.

#### Scenario: A subject reads the input

- **WHEN** `subject` is `({ orderId }) => \`Your receipt for order ${orderId}\`` and the input has no `orderId`
- **THEN** type-checking fails on `orderId`

#### Scenario: A send with the wrong input

- **WHEN** a handler calls `send` with an `input` that omits a required field
- **THEN** type-checking fails on that call

### Requirement: Subject, sender and reply address are values or functions

`subject`, `from` and `replyTo` SHALL each accept a value or a function of the input. The sender SHALL be
the `from` of the call; else the descriptor's `from`; else the `from` option of the selected adapter; else
the variable `EMAIL_FROM`, which RelKit SHALL read itself and no adapter SHALL. Through an entry, a send
with no sender from any of the four SHALL fail with a coded error that names the four places.

#### Scenario: The descriptor names no sender

- **WHEN** a descriptor has no `from` and the entry is `resend({ from: "Acme <hello@acme.dev>" })`
- **THEN** the email is sent from `Acme <hello@acme.dev>`

#### Scenario: Only the variable is set

- **WHEN** neither the descriptor nor the adapter names a sender and `EMAIL_FROM` is set
- **THEN** the email is sent from the value of `EMAIL_FROM`

#### Scenario: No sender anywhere

- **WHEN** an email is sent through an entry and no sender is set in the descriptor, the adapter or
  `EMAIL_FROM`
- **THEN** `send` fails with a coded error that names the call's `from`, the descriptor's `from`, the
  adapter's `from` and `EMAIL_FROM`, and no request is made

#### Scenario: The variable on the local outbox

- **WHEN** an email is sent to the local outbox, no entry exists and `EMAIL_FROM` is set
- **THEN** the stored email has the value of `EMAIL_FROM` as its sender

#### Scenario: The call names a sender

- **WHEN** the descriptor has `from: "Acme <hello@acme.dev>"` and a handler sends with
  `from: "Shop <shop@tenant.dev>"`
- **THEN** the email is sent from `Shop <shop@tenant.dev>`

### Requirement: Examples are named, typed inputs

`examples` SHALL be an object whose keys name inputs of the descriptor's input type. The first example
SHALL load by default in the Inspector. `relkit check` SHALL warn for an email without examples, because the
Inspector has nothing to preview, and SHALL fail for an example that does not match the input.

#### Scenario: An email without examples

- **WHEN** `relkit check` runs on an application with an email that declares no `examples`
- **THEN** it prints a coded warning that names the email and exits with success

#### Scenario: An example that does not match

- **WHEN** an example omits a required field of the input
- **THEN** type-checking fails on that example

### Requirement: An email selects its provider entry by `connection`

`connection` SHALL be optional and SHALL accept only the keys of the application's `providers` entries that
serve the capability `email`. An email SHALL use the entry its `connection` names; else the entry `default`
when it serves email; else the only entry that serves email.

#### Scenario: One email entry

- **WHEN** `providers` is `{ default: inngest(), email: resend() }` and an email names no connection
- **THEN** the email is sent through the entry `email`

#### Scenario: Two email entries and no name

- **WHEN** `providers` holds two email entries, neither keyed `default`, and an email names no connection
- **THEN** `relkit check` fails and lists both names

#### Scenario: A name that is not an email entry

- **WHEN** `connection` names a job service
- **THEN** type-checking reports one error on `connection`

### Requirement: A template is a default-exported component typed by its descriptor

An email template SHALL be a `.tsx` file whose default export is a component. `TemplateProps<"<id>">` SHALL
be the input type of the email with that id, read from `Relkit.Emails` of the generated registry, so the
shape is written once, in the schema, and the template imports no file of a service. `TemplateFor<"<id>">`
SHALL be the type of a component that accepts those props. An id no email has SHALL be a type error. Shared
layout and brand pieces SHALL be ordinary imports.

#### Scenario: A wrong prop

- **WHEN** a template declares `props: TemplateProps<"orders.receipt">`, reads `props.customer`, and the
  input has `customerName`
- **THEN** the editor and `tsc` report the error on `customer`

#### Scenario: An unknown id

- **WHEN** a template declares `props: TemplateProps<"orders.reciept">` and no email has that id
- **THEN** type-checking reports one error on the id

#### Scenario: A shared layout

- **WHEN** a template imports `EmailLayout` from `src/templates/emails/components/email-layout.tsx`
- **THEN** it renders inside that layout, and the layout is not itself a template with a name

#### Scenario: Two emails on one template

- **WHEN** `order-refund.email.ts` sets `template: "order-receipt"` and shares the input schema of
  `order-receipt.email.ts`
- **THEN** both emails render with `src/templates/emails/order-receipt.tsx`

### Requirement: Handlers send and render through the context

A function, task or job that declares an email under `dependencies.emails` SHALL reach its client at
`context.emails.<name>`. The client SHALL have `send(options)`, which returns `{ id }`, and
`render(input)`, which returns `{ subject, html, text }`.

#### Scenario: A receipt is sent

- **WHEN** a handler calls `context.emails.orderReceipt.send({ to, input })`
- **THEN** the selected entry receives one email and the call returns its `id`

#### Scenario: An email is rendered without sending

- **WHEN** a handler calls `context.emails.orderReceipt.render(input)`
- **THEN** it receives `subject`, `html` and `text`, and nothing is sent or stored

#### Scenario: An undeclared email

- **WHEN** a handler uses `context.emails.orderReceipt` without declaring it under `dependencies.emails`
- **THEN** type-checking fails

### Requirement: Options of `send`

`send` SHALL accept `to`, `input`, `attachments`, `cc`, `bcc`, `from`, `replyTo`, `headers` and `tags` on
every adapter, and `idempotencyKey`, `scheduledAt` and `provider` where the selected adapter offers them.
`to`, `cc` and `bcc` SHALL each accept one address or a list. `from` and `replyTo` SHALL override the
descriptor's for that call. `headers` and `tags` SHALL be records of string to string. An unknown option
SHALL be a type error on its key.

#### Scenario: Copy recipients

- **WHEN** a handler sends with `cc: "ops@acme.dev"` and `bcc: ["audit@acme.dev"]`
- **THEN** the provider request names both, and `app.emails.sent()` shows them on the entry

#### Scenario: A reply address for one call

- **WHEN** a handler sends with `replyTo: "support@tenant.dev"`
- **THEN** that email's reply address is `support@tenant.dev`, and the descriptor's `replyTo` is unchanged
  for other sends

#### Scenario: A custom header

- **WHEN** a handler sends with `headers: { "List-Unsubscribe": "<https://acme.dev/unsubscribe>" }`
- **THEN** the provider request carries that header

#### Scenario: Tags reach the provider in its own shape

- **WHEN** a handler sends with `tags: { kind: "receipt" }` through `resend()` and through `ses()`
- **THEN** Resend receives `tags` with the name `kind` and the value `receipt`, and Amazon SES receives
  `EmailTags` with the name `kind` and the value `receipt`

#### Scenario: A provider without tags

- **WHEN** a handler sends with `tags: { kind: "receipt" }` through `usesend()`, whose API has no tags field
- **THEN** the email is sent without them, and the adapter's documentation page states that it drops `tags`

#### Scenario: An unknown option

- **WHEN** a handler sends with `subjct: "Hello"`
- **THEN** type-checking reports one error on `subjct`

### Requirement: Every email goes out with HTML and text

`send` SHALL validate the input against the schema, render the template to HTML with the engine's async
`render`, and derive the text part from that HTML with the engine's `toPlainText`. Both parts SHALL be sent.
An input that fails validation SHALL reject before anything is rendered or sent.

#### Scenario: Both parts are sent

- **WHEN** an email is sent
- **THEN** the provider request carries an HTML body and a text body with the same content

#### Scenario: Invalid input at run time

- **WHEN** `send` receives an input that fails the schema
- **THEN** it fails with the validation issues, and no request reaches the provider or the outbox

### Requirement: A send records a span and fails with one declared error

`send` SHALL record a span that names the email, the entry and the outcome, and SHALL NOT record the
recipient, the subject or the body in it. A failure of the provider SHALL map to one declared error,
`emailSendFailed`, exported by `relkit/emails`, whichever adapter is selected. A function SHALL list it
under `errors` to `return` it.

#### Scenario: The provider rejects the request

- **WHEN** the provider answers a send with an error status
- **THEN** `send` yields `emailSendFailed`, and a handler that lists it under `errors` and returns it
  produces that error's declared response

#### Scenario: Every adapter maps to the same error

- **WHEN** Resend, useSend and Amazon SES each answer a send with an error status
- **THEN** each `send` yields `emailSendFailed`, with the entry's key and the provider's status

#### Scenario: A send is traced

- **WHEN** an email is sent inside a traced invocation
- **THEN** the trace shows a child span for the send with the email's id and the entry's key, and no
  recipient address

### Requirement: A call with no answer fails with the declared errors

`emailSendFailed` and `emailOperationFailed` SHALL carry `reason`, one of `provider`, `network` and
`timeout`, and `retryable`, which SHALL be true for `network`, `timeout`, a 429 and a 5xx. Every provider
call SHALL have a timeout of 30 seconds, which the entry's `timeout` option changes on any adapter, and
RelKit SHALL cancel the request through the abort signal of `EmailOperationContext`. RelKit SHALL NOT retry
a call.

#### Scenario: The provider does not answer in time

- **WHEN** a provider holds a send for longer than the timeout
- **THEN** the request is aborted and `send` yields `emailSendFailed` with `reason: "timeout"` and
  `retryable: true`

#### Scenario: The network fails

- **WHEN** the request of a send cannot reach the provider
- **THEN** `send` yields `emailSendFailed` with `reason: "network"` and `retryable: true`, and is not tried
  again

#### Scenario: The provider limits the rate

- **WHEN** the provider answers a send with 429
- **THEN** `send` yields `emailSendFailed` with `reason: "provider"`, the status 429 and `retryable: true`

#### Scenario: The provider refuses the message

- **WHEN** the provider answers a send with 422
- **THEN** `send` yields `emailSendFailed` with the status 422 and `retryable: false`

#### Scenario: A longer timeout for one entry

- **WHEN** the entry is `resend({ timeout: 60_000 })` and the provider answers after 40 seconds
- **THEN** the send succeeds

### Requirement: Attachments and idempotency

`attachments` SHALL accept objects with `bytes`, `filename` and `contentType`; the result of a PDF's
`render` SHALL be a valid attachment as is. `send` SHALL accept `idempotencyKey` only when the selected
adapter declares the capability `idempotency`, and the key SHALL then reach the provider, so a repeated send
with the same key delivers once. A key that reaches the runtime for another adapter SHALL fail with
`RELKIT_EMAIL_OPERATION_UNSUPPORTED`.

#### Scenario: A rendered PDF is attached

- **WHEN** a handler passes the result of `context.pdfs.invoice.render(input)` in `attachments`
- **THEN** the email carries a PDF attachment with that file name

#### Scenario: A send is repeated with the same key

- **WHEN** `send` runs twice with `idempotencyKey: "receipt/ord_1042"` through `resend()`
- **THEN** both requests carry the header `Idempotency-Key: receipt/ord_1042`

#### Scenario: A key on an adapter without idempotency

- **WHEN** a handler sends with an `idempotencyKey` through `ses()`, which does not declare `idempotency`
- **THEN** type-checking reports one error on `idempotencyKey`, and the adapter's documentation page states
  that Amazon SES does not deduplicate

#### Scenario: A key reaches the runtime through a cast

- **WHEN** code passes an `idempotencyKey` through a cast on an email whose adapter does not declare
  `idempotency`
- **THEN** the send fails with `RELKIT_EMAIL_OPERATION_UNSUPPORTED` naming `idempotencyKey`, and no request
  is made

### Requirement: One base contract for email adapters

`relkit` SHALL publish the entry `relkit/emails/provider` with the contract every email adapter implements:
the interface `EmailProvider`, with the required operation `send` and the optional operations `sendBatch`,
`get`, `update` and `cancel`, and the types `EmailMessage`, `EmailAttachment`, `EmailBatchResult`,
`EmailStatus`, `EmailCapabilities`, `EmailOperationContext` and the error `EmailProviderError`. Importing the
entry SHALL NOT load a module of `react` or `react-email`.

#### Scenario: An adapter with one operation

- **WHEN** an adapter's runtime implements `send` and nothing else
- **THEN** it satisfies `EmailProvider`, and an application sends emails through it

#### Scenario: The contract loads no engine

- **WHEN** an adapter's runtime imports `relkit/emails/provider`
- **THEN** no module of `react` or `react-email` is loaded

### Requirement: RelKit owns the common path of every email

For every adapter, RelKit SHALL validate the input, render the HTML and the text, resolve the sender, record
the span and map failures to the declared errors. An adapter SHALL receive an `EmailMessage` that is already
rendered, and SHALL only call its provider. An adapter SHALL report a provider failure by throwing
`EmailProviderError` with the provider's status.

#### Scenario: An adapter receives a finished message

- **WHEN** a handler sends an email through any adapter
- **THEN** the adapter's `send` receives the resolved sender, the recipients as lists, the subject, the HTML
  and the text, and never the template or the input

#### Scenario: An adapter throws

- **WHEN** an adapter's `send` throws `EmailProviderError` with the status 422
- **THEN** `send` yields `emailSendFailed` with the entry's key and the status 422

### Requirement: An adapter declares its capabilities as data

The descriptor an email adapter's factory returns SHALL declare its capabilities with literal types:
`schedule`, `update`, `cancel`, `status` and `idempotency` as `true` when supported, and `batch` as
`{ max, attachments, schedule }`. The capabilities SHALL be readable by the compiler and by `tsc` without
loading the adapter's `./runtime` export.

#### Scenario: The compiler reads the capabilities

- **WHEN** `relkit check` evaluates a configuration whose email entry declares `cancel`
- **THEN** the graph records that the entry supports `cancel`, and no `./runtime` module is loaded

#### Scenario: A batch capability with limits

- **WHEN** an adapter declares `batch: { max: 100, attachments: false, schedule: false }`
- **THEN** the graph records the three values for the entry

### Requirement: Optional operations are typed by the selected adapter

`context.emails.<name>` SHALL always have `send` and `render`. `sendBatch`, `get`, `update` and `cancel`
SHALL be callable only when the adapter of the entry the email selects declares the matching capability,
and `send` SHALL accept `scheduledAt` and `idempotencyKey` under the same rule. With no email entry it SHALL
have every operation, because the local outbox serves. The types SHALL come from the generated registry and
need only `tsc`, in development as in production.

#### Scenario: Development with an entry

- **WHEN** an application has `email: ses()` and is type-checked for `relkit dev`, where the local outbox
  serves
- **THEN** `cancel` is a type error, as it is for production

#### Scenario: An operation the adapter lacks

- **WHEN** a handler calls `context.emails.orderReceipt.cancel(id)` and the selected adapter does not declare
  `cancel`
- **THEN** type-checking reports one error on `cancel`

#### Scenario: An operation the adapter has

- **WHEN** the selected adapter declares `cancel`
- **THEN** the same call type-checks

#### Scenario: Two entries with different capabilities

- **WHEN** one email selects an entry that declares `status` and another selects an entry that does not
- **THEN** `get` exists on the first email's client and is a type error on the second's

### Requirement: The type error for a missing operation says why

The type error for an operation or an option that the selected adapter lacks SHALL name, in its text, the
entry, the adapter and the missing capability, so a developer reads why the member cannot be used and not
only that it does not exist.

#### Scenario: An operation the adapter lacks

- **WHEN** a handler calls `context.emails.orderReceipt.cancel(id)` and the email selects
  `providers.email`, which is `ses()`
- **THEN** the text of the type error names `providers.email`, `ses` and `cancel`

#### Scenario: An option the adapter lacks

- **WHEN** a handler sends with `scheduledAt` through an entry whose adapter does not declare `schedule`
- **THEN** type-checking reports one error on `scheduledAt`, and its text names the entry, the adapter and
  `schedule`

### Requirement: An unsupported operation fails with a coded error at run time

An optional operation or option that reaches the runtime for an adapter that does not declare it SHALL fail
with `RELKIT_EMAIL_OPERATION_UNSUPPORTED`, which names the operation or option, the entry's key and the
adapter, and SHALL make no provider request.

#### Scenario: A cast reaches the runtime

- **WHEN** code calls `cancel` through a cast on an email whose adapter does not declare `cancel`
- **THEN** the call fails with `RELKIT_EMAIL_OPERATION_UNSUPPORTED` naming `cancel`, the entry and the
  adapter, and no request is made

### Requirement: Scheduled sending

`send` SHALL accept `scheduledAt`, a `Date` or an ISO 8601 string, only when the selected adapter declares
`schedule`; otherwise the option SHALL be a type error on its key. A scheduled send SHALL return an `id` at
once. A time the provider refuses SHALL yield `emailSendFailed`.

#### Scenario: A scheduled email

- **WHEN** a handler sends with `scheduledAt` through an adapter that declares `schedule`
- **THEN** the provider request carries that time in the provider's own field and format, and `send` returns
  an `id`

#### Scenario: An adapter without scheduling

- **WHEN** a handler sends with `scheduledAt` and the selected adapter does not declare `schedule`
- **THEN** type-checking reports one error on `scheduledAt`

### Requirement: Updating and cancelling a scheduled email

`update(id, { scheduledAt })` SHALL move a scheduled email to a new time and `cancel(id)` SHALL stop it; each
SHALL return `{ id }`. The `id` SHALL be the opaque string `send` returned, and SHALL be enough for the same
adapter to find the email, whatever key its provider uses.

#### Scenario: A scheduled email is moved

- **WHEN** a handler calls `update(id, { scheduledAt })` for an email that is still scheduled
- **THEN** the provider receives the new time for that email

#### Scenario: A scheduled email is cancelled

- **WHEN** a handler calls `cancel(id)` for an email that is still scheduled
- **THEN** the provider cancels it, and a later `get(id)` on an adapter with `status` returns `canceled`

#### Scenario: An email that has already gone out

- **WHEN** a handler calls `cancel(id)` for an email the provider has already sent
- **THEN** the call yields `emailOperationFailed` with the operation `cancel` and the provider's status

### Requirement: Reading the status of a sent email

`get(id)` SHALL return `{ id, status, scheduledAt?, providerStatus }`. `status` SHALL be one of `scheduled`,
`queued`, `sent`, `delivered`, `bounced`, `complained`, `canceled`, `failed` and `unknown`. Each adapter
SHALL map its provider's values to these and SHALL keep the provider's own value in `providerStatus`. A
value the adapter does not know SHALL map to `unknown`.

#### Scenario: A delivered email

- **WHEN** a handler calls `get(id)` for an email its provider reports as delivered
- **THEN** it receives `status: "delivered"` and the provider's own word in `providerStatus`

#### Scenario: A provider value without a mapping

- **WHEN** the provider reports a state the adapter has no mapping for
- **THEN** `status` is `unknown` and `providerStatus` carries the provider's value

### Requirement: Batch sending

`sendBatch(list)` SHALL take items with the options of `send`, render each, make one provider call, and
return one result per item in the order given: `{ id }`, or `{ error }` with the provider's status. A list
longer than the adapter's `max`, and an item that carries attachments or `scheduledAt` where the adapter's
batch does not take them, SHALL be refused before any provider request.

#### Scenario: A batch of receipts

- **WHEN** a handler calls `sendBatch` with three items through an adapter that declares `batch`
- **THEN** the provider receives one request, and the call returns three results in the order given

#### Scenario: One item is refused by the provider

- **WHEN** the provider accepts two of three messages
- **THEN** the call returns two results with an `id` and one with an `error`, at the index of its item

#### Scenario: A list over the limit

- **WHEN** a handler passes 101 items to an adapter whose `batch.max` is 100
- **THEN** the call fails with a coded error that names the limit, and no request reaches the provider

#### Scenario: The provider refuses the whole call

- **WHEN** the provider answers the batch request with an error status
- **THEN** `sendBatch` yields `emailSendFailed`

### Requirement: A second declared error for the other operations

A provider failure in `get`, `update` or `cancel` SHALL map to one declared error, `emailOperationFailed`,
exported by `relkit/emails`. It SHALL carry the operation, the entry's key and the provider's status,
whichever adapter is selected. A function SHALL list it under `errors` to `return` it.

#### Scenario: An unknown id

- **WHEN** a handler calls `get` with an id the provider does not know
- **THEN** the call yields `emailOperationFailed` with the operation `get` and the provider's status

### Requirement: Provider-only options go in one typed field

`send` and each item of `sendBatch` SHALL accept `provider`, whose type is the extras the selected adapter
declares. An adapter that declares no extras SHALL have no `provider` field, so passing one is a type error.
RelKit SHALL pass the value to the adapter unchanged. No provider-only option SHALL be added to the shared
options of `send`.

#### Scenario: An option of the selected adapter

- **WHEN** a handler sends with `provider: { configurationSet: "receipts" }` through `ses()`
- **THEN** the call type-checks and the adapter receives that value on the message

#### Scenario: An option of another adapter

- **WHEN** the same call is compiled with `resend()` as the selected entry
- **THEN** type-checking reports one error on `provider`

### Requirement: The local outbox implements every operation

The local outbox SHALL implement `send`, `sendBatch`, `get`, `update` and `cancel`, and SHALL declare every
capability. A scheduled email SHALL be stored with the status `scheduled` and never delivered; `update` SHALL
move its time, and `cancel` SHALL mark it `canceled`. It SHALL record the `provider` value it is given.

#### Scenario: A scheduled email in development

- **WHEN** a handler sends with `scheduledAt` under `relkit dev` with no email entry
- **THEN** the outbox stores the email with the status `scheduled` and its time, and `get` returns both

#### Scenario: A cancelled email in a test

- **WHEN** a test invokes a function that schedules an email and then cancels it
- **THEN** `app.emails.sent()` has one entry with the status `canceled`

### Requirement: The local outbox holds to the configured entry

When an email entry exists, the local outbox SHALL stand in for it with that entry's adapter's capabilities:
an operation or option the adapter does not declare SHALL fail with `RELKIT_EMAIL_OPERATION_UNSUPPORTED`,
and a batch the adapter would refuse SHALL be refused. With no entry it SHALL accept everything.

#### Scenario: An operation the entry's adapter lacks

- **WHEN** `relkit dev` runs with `email: ses()` and code calls `cancel` through a cast
- **THEN** the call fails with `RELKIT_EMAIL_OPERATION_UNSUPPORTED`, as it would in production

#### Scenario: A batch over the entry's limit

- **WHEN** `relkit dev` runs with `email: resend()` and a handler passes 101 items to `sendBatch`
- **THEN** the call is refused and nothing is stored

### Requirement: The local outbox stores a send with no sender

On the local outbox, a send that resolves no sender SHALL NOT fail. The email SHALL be stored with a
placeholder sender and the mark `sender not set`, and the outbox SHALL print one line that names
`EMAIL_FROM`.

#### Scenario: The first send of a scaffolded email

- **WHEN** a project adds an email with `relkit add email welcome`, sets no sender and sends it under
  `relkit dev`
- **THEN** the email is stored with the mark `sender not set`, and one line names `EMAIL_FROM`

### Requirement: Email adapters call the provider with `fetch`

Each email adapter SHALL depend only on `relkit`, SHALL call its provider's HTTP API with `fetch` and no
provider SDK, SHALL be serializable data at authoring time, and SHALL keep its executable code behind a
separate `./runtime` export. Adapter factories SHALL be named in lower case without a `use` prefix
(`usesend`, not `useSend`), because a `use` prefix reads as a React hook and trips the hooks lint rule.

#### Scenario: An adapter is evaluated by the compiler

- **WHEN** `relkit check` evaluates a configuration with `email: resend()`
- **THEN** no network call is made and no module of the adapter's `./runtime` export is loaded

#### Scenario: A production install

- **WHEN** an application installs `@relkit/resend`
- **THEN** no provider SDK is added to its dependency tree

### Requirement: Email adapters share a public conformance suite

`@relkit/testing` SHALL publish a conformance suite for email adapters, beside the suites for buckets, cache
and agents. `@relkit/resend`, `@relkit/usesend`, `@relkit/ses`, the local outbox and the email provider
starter SHALL pass every case that applies to them. The suite SHALL cover both parts of the body, every
option of `send`, attachments, an aborted call and the mapping of failures to the declared errors. A
third-party adapter SHALL be able to run it without RelKit's repository.

#### Scenario: An adapter ignores the abort signal

- **WHEN** the suite aborts a call and the adapter's request goes on
- **THEN** the suite fails and names the abort case

#### Scenario: The first-party adapters pass

- **WHEN** the email conformance suite runs
- **THEN** the three adapters, the local outbox and the starter pass every case that applies to them

### Requirement: The conformance suite follows the declared capabilities

The suite SHALL always run the cases of `send`. It SHALL run the cases of `sendBatch`, `get`, `update`,
`cancel`, `scheduledAt` and the idempotency key only for an adapter that declares the matching capability,
and SHALL report the others as not applicable. It SHALL fail an adapter that declares an operation its
runtime does not implement, and one whose runtime implements an operation it does not declare.

#### Scenario: An adapter with `send` only

- **WHEN** the suite runs against an adapter that declares no capability
- **THEN** the cases of `send` run, and the cases of the optional operations are reported as not applicable

#### Scenario: A declared operation is missing

- **WHEN** an adapter declares `cancel` and its runtime has no `cancel`
- **THEN** the suite fails and names `cancel`

#### Scenario: Every case runs in RelKit's own tests

- **WHEN** the suite runs against the local outbox
- **THEN** no case is reported as not applicable

#### Scenario: A third-party adapter runs the suite

- **WHEN** an adapter outside the repository imports the suite from `@relkit/testing` and runs it against its
  own HTTP stub
- **THEN** the suite reports each case as passed, failed or not applicable, with the option it checked

### Requirement: Every variable of an email adapter has an option

Every variable an email adapter reads SHALL have an option that takes a value or an environment binding,
and a secret one SHALL take only a secret environment binding, which keeps every secret out of the
graph. An application can then declare two entries of one adapter: `apiKey` on `resend()` and `usesend()`, `url`
on `usesend()`, and `region` and `credentials` on `ses()`.

#### Scenario: Two Resend accounts

- **WHEN** an application declares
  `providers: { email: resend(), news: resend({ apiKey: binding.secret("NEWS_RESEND_API_KEY") }) }`
- **THEN** it compiles, `providers.email` authenticates with `RESEND_API_KEY` and `providers.news` with
  `NEWS_RESEND_API_KEY`, and an email with `connection: "news"` is sent through the second account

### Requirement: An email entry reads its variables by the plain name

An email entry SHALL read its variables by the plain name under any key of `providers`, with no prefix from
the key. Two entries of one adapter that would read the same variables SHALL be refused with
`RELKIT_APP_ENTRY_NAME_CONFLICT`, as `providers` entries are today.

#### Scenario: A key that is not `email`

- **WHEN** an application declares `providers: { mail: resend() }` and starts with `relkit start`
- **THEN** the entry reads `RESEND_API_KEY`, and no `MAIL_RESEND_API_KEY` is read

#### Scenario: Two entries that read the same key

- **WHEN** an application declares `providers: { email: resend(), news: resend() }`
- **THEN** `relkit check` fails with `RELKIT_APP_ENTRY_NAME_CONFLICT`, names both entries and says to pass
  the names of one as options

### Requirement: Resend adapter

`@relkit/resend` SHALL export `resend(options?)`. It SHALL send with
`POST https://api.resend.com/emails`, authenticate with `RESEND_API_KEY` or the `apiKey` option, send a
`User-Agent` header, pass an idempotency key in the `Idempotency-Key` header, and accept `from` as the
default sender for every email.

#### Scenario: A default sender

- **WHEN** the entry is `resend({ from: "Acme <hello@acme.dev>" })` and an email names no `from`
- **THEN** the request body has `from` set to `Acme <hello@acme.dev>`

#### Scenario: The key is missing

- **WHEN** `RESEND_API_KEY` is not set and the application starts with `relkit start`
- **THEN** startup fails and names `RESEND_API_KEY` and the entry that reads it

### Requirement: Resend adapter operations

`@relkit/resend` SHALL declare `schedule`, `update`, `cancel`, `status`, `idempotency` and
`batch: { max: 100, attachments: false, schedule: true }`. It SHALL schedule with `scheduled_at`, read a
status with `GET /emails/{id}`, move a scheduled email with `PATCH /emails/{id}`, cancel with
`POST /emails/{id}/cancel`, and send a batch with `POST /emails/batch`.

#### Scenario: A scheduled email is cancelled

- **WHEN** a handler schedules an email through `resend()` and calls `cancel` with the returned `id`
- **THEN** Resend receives `POST /emails/{id}/cancel` for that id

#### Scenario: A batch item with an attachment

- **WHEN** a handler passes an item with `attachments` to `sendBatch` through `resend()`
- **THEN** type-checking reports one error on `attachments`, because Resend's batch takes none

### Requirement: useSend adapter

`@relkit/usesend` SHALL export `usesend(options?)`. It SHALL send with `POST {url}/api/v1/emails`,
authenticate with `USESEND_API_KEY` or the `apiKey` option, and use the hosted service at `app.usesend.com`
when `url` is not set. `url` SHALL accept an environment binding, so a self-hosted instance is named by a
variable.

#### Scenario: A self-hosted instance

- **WHEN** the entry is `usesend({ url: binding.url("USESEND_URL") })` and `USESEND_URL` is
  `https://mail.acme.dev`
- **THEN** emails are sent to `https://mail.acme.dev/api/v1/emails`

#### Scenario: The hosted service

- **WHEN** the entry is `usesend()`
- **THEN** emails are sent to `https://app.usesend.com/api/v1/emails`

### Requirement: useSend adapter operations

`@relkit/usesend` SHALL declare `schedule`, `update`, `cancel`, `status`, `idempotency` and
`batch: { max: 100, attachments: true, schedule: true }`. It SHALL schedule with `scheduledAt`, pass the
idempotency key in the `Idempotency-Key` header, read a status from the latest event of
`GET /api/v1/emails/{id}`, move a scheduled email with `PATCH /api/v1/emails/{id}`, cancel with
`POST /api/v1/emails/{id}/cancel`, and send a batch with `POST /api/v1/emails/batch`.

#### Scenario: The status of a delivered email

- **WHEN** useSend's latest event for an email is `DELIVERED`
- **THEN** `get` returns `status: "delivered"` and `providerStatus: "DELIVERED"`

#### Scenario: A scheduled email is moved

- **WHEN** a handler calls `update(id, { scheduledAt })` through `usesend()`
- **THEN** useSend receives `PATCH /api/v1/emails/{id}` with the new `scheduledAt`

### Requirement: Amazon SES adapter

`@relkit/ses` SHALL export `ses(options?)`. It SHALL send with the API v2 `SendEmail` operation,
`POST https://email.{region}.amazonaws.com/v2/email/outbound-emails`, with the body in `Content.Simple`. It
SHALL sign each request with Signature Version 4 itself and SHALL NOT depend on an AWS SDK. It SHALL accept
`from` as the default sender.

#### Scenario: The region names the host

- **WHEN** the entry is `ses({ region: "eu-west-1" })`
- **THEN** emails are sent to `https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails` with a
  Signature Version 4 `Authorization` header

#### Scenario: An attachment

- **WHEN** a handler sends a rendered PDF in `attachments` through `ses()`
- **THEN** the request carries it in `Content.Simple.Attachments`, and no raw MIME message is built

### Requirement: Amazon SES adapter settings and capabilities

`ses()` SHALL read `region` and `credentials` from its options, as values or environment bindings, and
otherwise from `SES_REGION`, `SES_ACCESS_KEY_ID` and `SES_SECRET_ACCESS_KEY`. It SHALL accept
`configurationSet`, and `provider: { configurationSet }` on a send SHALL override it for that email. It
SHALL declare no capability, because `SendEmail` has no scheduling, idempotency key or batch of different
messages.

#### Scenario: Credentials are missing

- **WHEN** `SES_SECRET_ACCESS_KEY` is not set, the entry names no credentials and the application starts
  with `relkit start`
- **THEN** startup fails and names `SES_SECRET_ACCESS_KEY` and the entry that reads it

#### Scenario: A configuration set for one email

- **WHEN** the entry is `ses({ configurationSet: "default" })` and a handler sends with
  `provider: { configurationSet: "receipts" }`
- **THEN** that request has `ConfigurationSetName` set to `receipts`

#### Scenario: Scheduling is not offered

- **WHEN** a handler sends with `scheduledAt` through `ses()`
- **THEN** type-checking reports one error on `scheduledAt`

### Requirement: Amazon SES adapter credentials

`credentials` of `ses()` SHALL be an access key, a secret key and an optional `sessionToken`, each a value
or an environment binding, and a session token SHALL be sent in `X-Amz-Security-Token` and signed. The
adapter SHALL NOT read the AWS credential chain: no instance role and no web identity.

#### Scenario: Temporary credentials

- **WHEN** the entry names `credentials` with a `sessionToken`
- **THEN** each request carries `X-Amz-Security-Token` with that token, and the signature covers it

#### Scenario: A machine with an instance role and no keys

- **WHEN** the application starts with `relkit start` on a machine that has an instance role, and neither
  the entry nor the variables name credentials
- **THEN** startup fails and names `SES_ACCESS_KEY_ID`, and no metadata address is called

### Requirement: Development sends to the local outbox

Under `relkit dev`, RelKit SHALL send every email to a built-in local outbox, whether or not a `providers`
entry serves `email`. The outbox SHALL render every email, store it under `.relkit/state` with its
recipient, subject, HTML, text, attachments and status, and send nothing. `relkit dev --send-emails` SHALL
send through the configured entry instead. Outside development, `relkit check` SHALL fail for an application
that defines an email and has no email entry.

#### Scenario: Development with an entry

- **WHEN** `relkit dev` runs an application with `providers: { email: resend() }`, and a handler sends an
  email
- **THEN** the email is stored under `.relkit/state` and no request reaches Resend

#### Scenario: Real sending is asked for

- **WHEN** `relkit dev --send-emails` runs the same application and a handler sends an email
- **THEN** the request goes to Resend and nothing is stored in the outbox

#### Scenario: Development without an entry

- **WHEN** `relkit dev` runs an application with an email and no email entry, and a handler sends it
- **THEN** `send` returns an `id`, the email is stored under `.relkit/state`, and no network request is made

#### Scenario: A production build without an entry

- **WHEN** `relkit check` runs for production on an application with an email and no email entry
- **THEN** it fails and names the email and the `providers` key that needs an entry

### Requirement: Tests read the outbox

`@relkit/testing` SHALL use the local outbox for every email, whatever the application's entry.
`app.emails.sent()` SHALL return, in send order, what was rendered and to whom: the email's id, the
recipient, the subject, the HTML, the text, the attachments, the status, and `scheduledAt` and `provider`
when the send carried them. No test SHALL reach a provider unless it
replaces the provider explicitly.

#### Scenario: A test asserts a receipt

- **WHEN** a test invokes a function that sends `orders.receipt` to `ada@example.com`
- **THEN** `app.emails.sent()` has one entry for `orders.receipt` with that recipient and its rendered
  subject, and no network request was made

#### Scenario: Nothing was sent

- **WHEN** a test invokes a function that sends no email
- **THEN** `app.emails.sent()` is empty
