# Design

## Context

This design is revision 2 of the research and API proposal for `defineEmail` and `definePdf`, dated
10 December 2026. It was read against `rel-kit/relkit` at commit `837a27d` ("release RelKit 1.0.0", #253) and
the libraries' current documentation. **Nothing below was run**: no library was installed or rendered on Bun
1.3.10 or Node 22, so every "works on" statement is the library's own claim until the spike of phase 1
confirms it.

### What the 1.0 code dictates

| Fact in the repository | Consequence for the design | Decision |
| --- | --- | --- |
| `defineApp` takes named entries under `database`, `cache`, `storage`, `providers`; the adapter's capability decides what an entry serves (`app-provider.types.ts`) | `providers: { email: resend() }` fits as is. Add `"email"` to `APP_PROVIDER_CAPABILITIES` and to `ConnectionNamesOf`. | D2 |
| Features name their entry with `connection` and fall back to `default` or the only entry | `defineEmail({ connection })` follows the same rule. | D2, D8 |
| The compiler finds descriptors by their `define*` call and file suffix (`source-facts-factory.ts`, `source-id-helpers.ts`: `bucket: { category: "buckets", suffixes: ["bucket"] }`) | Add `email: { category: "emails", suffixes: ["email"] }` and `pdf: { category: "pdfs", suffixes: ["pdf"] }`. | D5 |
| `defineService` has no `buckets` or `cache` member; handlers reach them through `dependencies` | `dependencies: { emails: { … }, pdfs: { … } }` → `context.emails.x.send()`, `context.pdfs.x.render()`. Nothing is added to `service.ts`. | D7 |
| The generator writes `context-registry.d.ts` (global `Relkit.ApplicationConnections`, `TaskRegistry`, `JobRegistry`) and `route-module-checks.ts`, both listed in the project's `tsconfig.json` | Template names go in the registry; props-against-input assertions go in a generated `template-checks.ts`. | D10 |
| Generated projects load the `@relkit/cli/editor` TypeScript plugin | Template-name diagnostics and go-to-definition belong there. | D10 |
| Generated `tsconfig.json`: no `jsx`, `include: ["src/**/*.ts", …]`, and the two generated files under `files` | `relkit add email` and `relkit add pdf` add `"jsx": "react-jsx"` and `src/templates/**/*.tsx`, and list `template-checks.ts` under `files`. | D16 |
| The compiler and the Node TypeScript hooks already handle `.tsx` | No new loader. | D16 |
| `@relkit/s3` depends only on `relkit` and signs requests itself; adapters are data at authoring time with a separate `./runtime` export | Email adapters call the provider's HTTP API with `fetch`. No SDKs. | D3 |
| `providers-local` holds local buckets, cache and jobs, and only `@relkit/testing` uses it. At 1.0 a feature without its store fails the check in development too: "No local provider SHALL stand in for a missing store" (`application-configuration`) | The local outbox is a stated exception to that rule: `relkit dev` and tests send to it, and nothing leaves the machine. | D4 |
| `relkit` core has no React dependency; schema libraries are optional peers | `react`, `react-email` and `takumi-pdf` become optional peers that the `add` commands install. | D17 |
| Inspector actions are a closed vocabulary (`function.invoke`, `job.trigger`, …) | Add `email.render`, `email.send`, `pdf.render`. | D18 |
| The Inspector has `SchemaForm`, a theme store, a confirmation dialog and a bucket `PdfPreview` | Reuse all four. | D18 |

### History of this design

Three refinements were agreed between revision 1 and revision 2, and a second read of the repository corrected
four points of revision 1. They are kept here because each explains a decision below.

| Change | Why | Decision |
| --- | --- | --- |
| Descriptors are plain `.ts`; the JSX lives in `templates/` inside each service | Agreed. Descriptors stay data, like every other RelKit descriptor. | D5 |
| The template is found by name; `template` is an optional string | Agreed. The compiler generates the import. | D5, D10 |
| **Correction:** emails and PDFs are not registered on `defineService` | `DefineServiceOptions` takes only `functions`, `events`, `tasks` and `jobs`. Buckets and caches are discovered by the compiler and reached through `dependencies`; emails and PDFs do the same. | D7 |
| **Correction:** editor support for template names is available from the start | Generated projects already load a TypeScript plugin, `@relkit/cli/editor`. Go-to-definition on a template name can be added there. | D10 |
| **Correction:** the generated `tsconfig.json` needs two edits, not one | It has no `jsx` option and includes only `src/**/*.ts`. `relkit add email` must add `"jsx": "react-jsx"` and `src/**/*.tsx`. | D16 |
| **Change:** a PDF's theme is an input field, not a second `render` argument | A template is a component whose props are the input. The Inspector's toggle drives a field named `theme` when the schema has one. | D13 |
| **Change:** names resolve only inside the descriptor's own service | Revision 1's fallback to `src/platform/templates/` allowed one template to shadow another. Shared pieces are ordinary imports instead. | D6 |

Revision 3 is the owner's answers of 10 December 2026 to the open questions of this change. Two of them
replace a point of revision 2; the others fill gaps and are listed under "Decisions by the owner".

| Change | Why | Decision |
| --- | --- | --- |
| **Change:** every template of the application lives in `src/templates/emails/` and `src/templates/pdfs/`, in every layout | Owner's answer. Revision 2 placed `templates/` inside each service and resolved a name only there. One folder gives one place to look and the same rule for the grouped and the flat layout. | D5, D6 |
| **Change:** a template name is unique in the application | Follows from one folder. Revision 2's rule, "names resolve only inside the descriptor's own service", is replaced. Shadowing cannot happen, because there is one place a name can be. | D6, D10 |
| **Change:** the PDF page has no "Save to bucket" | Owner's answer. The button would write the rendered file to a bucket as a test convenience; Download gives the file, and a handler stores a PDF with `context.buckets.x.put`. The Inspector gets no write action for buckets. | D18 |

Revision 4 is the owner's request of 11 December 2026: one base contract that every email provider builds
on, and seven providers instead of three. The owner named eight; Loops was dropped the same day (D23).

| Change | Why | Decision |
| --- | --- | --- |
| **Change:** the email adapter contract has one required operation and four optional ones (`sendBatch`, `get`, `update`, `cancel`), switched on by capabilities | Owner's request for a base that exposes the core methods and that each provider lines up with. Revision 3's contract had one operation, `send`. | D21 |
| **Change:** `send` gains `scheduledAt` and a typed `provider` field | `update` and `cancel` act on a scheduled email, so scheduling comes with them. `provider` is how an adapter extends the base. | D21, D22 |
| **Change:** batch sending is an optional operation | Revision 3 sent one email per call and did not use Resend's batch endpoint. | D3, D21 |
| **Change:** Amazon SES is built in this change | Owner's request. Revision 3 listed it as a non-goal that was not researched. | D23, D24 |
| **Change:** Postmark is prepared, not built | Owner's request to build Resend, useSend and Amazon SES and prepare the rest. Its facts from the research move to its sheet. | D23, D24 |
| **Change:** SendGrid, Mailgun and Brevo are prepared | Owner's request. Each gets a sheet a contributor can build from. | D23, D24 |
| **Change:** Loops is not on the list | The owner named it, the provider research found that it cannot take a rendered email, and the owner dropped it. | D23 |
| **Change:** a second declared error, `emailOperationFailed` | `get`, `update` and `cancel` can fail, and `emailSendFailed` names a send. | D21 |

Revision 5 is the review of 11 December 2026. A second reader checked the change against the repository and
raised twelve points, and the owner took the ones below. Two correct a fact; the others fill a gap. What was
not taken is listed under "Decisions by the owner (2026-12-11, after the review)".

| Change | Why | Decision |
| --- | --- | --- |
| **Correction:** buckets, cache and jobs do not fall back to a local provider in development | Revision 2 said they do. At 1.0 the check fails for a missing store, in development too. The local outbox is an exception and is now stated as one. | D4 |
| **Change:** `relkit dev` always sends to the local outbox, whatever the entry | With `email: resend()` in the configuration, revision 4 sent real mail from development. Real sending from `relkit dev` is now asked for with a flag. | D4 |
| **Change:** `idempotencyKey` follows its capability | Revision 4 accepted the key on every adapter and dropped it where the provider has none, so a retried job could send twice with no warning. It is now a type error there, as `scheduledAt` is. | D21 |
| **Correction:** `tsconfig.json` needs three edits, not two, and the project needs `@types/react` | `template-checks.ts` has to be listed under `files`, as the two generated files are today, or the props check never runs. | D16 |
| **Change:** `relkit/pdfs` exports its own `TemplateFor` | The generated assertion for a PDF needs it, and a project with PDFs only has no `react-email`. | D10, D14 |
| **Change:** RelKit reads `EMAIL_FROM`, not each adapter | The local outbox has no adapter, and a scaffolded email needs a sender on its first send. | D11 |
| **Change:** a failure with no answer from the provider has a rule | Revision 4 mapped only a provider's answer. Network failures and timeouts were unspecified. | D11 |
| **Change:** a PDF's fonts are files of the project | Takumi has no browser and reads no font of the machine; revision 4 said nothing about fonts. | D25 |
| **Change:** pdfcn blocks are fetched at a recorded revision | Takumi is pinned exactly and the blocks were fetched at the latest revision. | D15 |
| **Change:** `ses()` takes a session token | `@relkit/s3` does. The AWS credential chain is a non-goal. | D24 |
| **Change:** the Letter preset is a preview override, and the Inspector's read API has a requirement | The preset rendered a size that production's `render(input)` cannot produce. | D18 |
| **Change:** a flat-layout service named `templates` is an error beside an email or a PDF | In the flat layout a folder under `src` with a `service.ts` is a service. | D5 |

Revision 6 is the review of 12 December 2026. It read the change for where the files live, for the define
APIs and for the provider setup, and asked one more question: what has to stay where it is when RelKit later
gets web pages and mobile screens. It raised eight points and the owner took all of them. One replaces an
answer of 10 December, and one corrects a fact.

| Change | Why | Decision |
| --- | --- | --- |
| **Change:** the pieces templates share live under `src/templates/`, not `src/platform/templates/` | Replaces the answer of 10 December. Two folders were named `templates` and one of them held no template, and Platform, which holds the environment and configuration, took on React, copied blocks and font files. All the JSX of the backend is now under one root. | D5, D6, D15, D25 |
| **Change:** only a file directly in `src/templates/emails/` or `src/templates/pdfs/` is a template | Revision 5 did not say whether a file in a subfolder gets a name. The subfolders now hold the shared pieces. | D6, D10 |
| **Change:** `tsconfig.json` includes `src/templates/**/*.tsx`, not `src/**/*.tsx` | The wide pattern gives the backend's type-check every `.tsx` file that is ever put under `src`. Narrowing it later would edit every project that has an email. | D16 |
| **Change:** `RELKIT_TEMPLATE_TSCONFIG` asks whether the templates are included, and does not look for one pattern | A check for a literal pattern makes the pattern a contract. | D16 |
| **Change:** a template types its props by the descriptor's id, `TemplateProps<"orders.receipt">` | Revision 5 used a type-only import of the descriptor file. It was the one import into a service that did not go through `service.ts`, and the layout migration had to rewrite it. | D9, D10, D14 |
| **Change:** `relkit check` warns when two descriptors reach one template by file name | `relkit add` stops on a taken name. Two descriptors written by hand shared a template with no message when their inputs fit. | D6 |
| **Correction:** an entry of `providers` reads its variables by the plain name under any key, and every variable an email adapter reads has an option | Revision 5 said `<KEY>_SES_*` is read for another key. `providers` entries have no such prefix, and two entries of one adapter are refused unless one names its variables through options. `resend()` and `usesend()` had no option for the key. | D2, D3, D24 |
| **Change:** the type error for an operation the adapter lacks names the entry, the adapter and the capability | "Property `cancel` does not exist" does not say why. | D21 |
| **Change:** the spike covers a fullstack project, and the first add keeps the `react` the project has | In the fullstack template `web/tsconfig.json` extends the root file, and `react` is already a dependency. | D16, D17 |

## Goals and non-goals

Goals, one per point of the research's recommendation:

1. **Email engine: React Email 6**, hidden behind `relkit/emails`. Developers import components and
   `defineEmail` from RelKit only.
2. **Email providers go in the existing `providers` map**: `providers: { email: resend() }`. One new
   capability (`email`), no new `defineApp` key. Ship `@relkit/resend`, `@relkit/usesend` and
   `@relkit/ses` as `fetch`-only adapters, plus a built-in local outbox for development. Every adapter
   implements one base contract (D21), and Postmark, SendGrid, Mailgun and Brevo are prepared for
   contributors (D23). The research named Postmark as the third adapter; the owner replaced it with Amazon
   SES on 11 December 2026.
3. **PDF engine: Takumi** (`takumi-pdf`) with the `@pdfcn/takumi` components: HTML and Tailwind, the same
   model as emails. pdfcn is not built on react-pdf; it is built on Takumi and Forme, so "react-pdf + pdfcn"
   does not exist. Takumi is pre-1.0, so it is pinned exactly.
4. **Descriptor in `.ts`, template in `.tsx`, linked by file name.** No import to write in the common case.
5. **Both features start in Labs**, from an approved OpenSpec change, as the maturity rule requires for a new
   descriptor kind or provider family.
6. **Inspector: two new pages**, Emails and PDFs, with a schema-driven form, live preview, light/dark toggle,
   width or page-size presets, "Send test" and an outbox.

Non-goals of this change:

- Background sending. `send` is direct. A `queue()` through the application's job entry is a natural second
  step, left out to keep the first version small. The owner decided it is not planned for now.
- An SMTP adapter. It was not researched, and the owner decided it is not planned for now. Amazon SES was
  in this list until 11 December 2026 and is now built (D23).
- Building the Postmark, SendGrid, Mailgun and Brevo adapters. This change prepares them (D23); each is
  built later against its sheet.
- A Loops adapter. Loops sends templates stored in Loops and takes no rendered email; the owner dropped it
  (D23).
- Delivery events from a provider's webhooks. `get` reads a status on request; nothing is pushed.
- Retrying a failed send inside RelKit. `send` reports the failure and whether a retry can help; the job or
  task that sends decides (D11).
- The AWS credential chain for `ses()`: no instance role and no web identity. It takes an access key, a
  secret key and an optional session token, as `@relkit/s3` does (D24).
- Writing to a bucket from the Inspector (D18).
- Promising what an email client renders. The dark preview is an emulation (D18).
- Reflowing PDF content. A PDF has a fixed page (D18).
- Moving either feature to Core. That is a later change with its own bar.

## Decisions

### D1: The email engine is React Email 6, behind `relkit/emails`

- One package now. Version 6 (April 2026) moved components and `render` into `react-email`;
  `@react-email/components` is deprecated. Latest read: 6.11.8 (6 November 2026).
- `render()` is async and returns HTML; `toPlainText(html)` gives the text part. RelKit calls both, so every
  email goes out with HTML and text.
- Tailwind 4 is supported through its `Tailwind` component.
- Dark mode is the weak spot of email, not of the library: React Email's guidance is to avoid Tailwind `dark:`
  classes because most clients ignore them. Gmail and Outlook on Windows have essentially no
  `prefers-color-scheme` support.

`relkit/emails` re-exports the components, so application code never imports `react-email`.

### D2: Email providers are entries of `providers`

One new capability, `email`, and no new `defineApp` key. `"email"` is added to `APP_PROVIDER_CAPABILITIES`
and to `ConnectionNamesOf`. `defineEmail({ connection })` follows the existing selection rule: the named
entry, else `default`, else the only entry that can serve it.

```ts title="relkit.config.ts"
import { defineApp } from "relkit/config";
import { inngest } from "@relkit/inngest";
import { resend } from "@relkit/resend";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  // Reads RESEND_API_KEY. `relkit dev` sends to the local outbox, with or without this entry (D4).
  providers: { default: inngest(), email: resend() },
  inspector: { enabled: true },
});
```

```ts
import { env as binding } from "relkit/config";
import { ses } from "@relkit/ses";
import { usesend } from "@relkit/usesend";

usesend({ url: binding.url("USESEND_URL") }); // self-hosted; USESEND_API_KEY
ses({ region: "eu-west-1" }); // SES_ACCESS_KEY_ID, SES_SECRET_ACCESS_KEY
resend({ from: "Acme <hello@acme.dev>" }); // default sender for every email
resend({ apiKey: binding.secret("NEWS_RESEND_API_KEY") }); // a second Resend entry names its own key
```

**Variables of an entry.** An entry of `providers` reads its variables by the plain name, whatever its key:
`providers: { mail: resend() }` reads `RESEND_API_KEY`, not `MAIL_RESEND_API_KEY`. The `<KEY>_` prefix that
`storage`, `cache` and `database` entries get does not exist for `providers` (`withVariables` in
`app-entry-normalization.ts`). Two entries of one adapter would then read the same variables, and
`defineApp` refuses them with `RELKIT_APP_ENTRY_NAME_CONFLICT` and the words "Pass the names of one as
options" (`sharedVariableConflicts`). So every variable an email adapter reads has an option that takes an
environment binding (D3), and an application with two Resend accounts, one for receipts and one for news,
writes:

```ts
providers: {
  default: inngest(),
  email: resend(), // RESEND_API_KEY
  news: resend({ apiKey: binding.secret("NEWS_RESEND_API_KEY"), from: "Acme News <news@acme.dev>" }),
},
```

With two email entries and neither keyed `default`, an email names its entry with `connection`; the
selection rule is unchanged.

The research's sample had `postmark({ messageStream: "outbound" }); // POSTMARK_SERVER_TOKEN` as its second
line. Postmark is prepared and not built in this change (D23), so that line is kept in Postmark's sheet (D24).

Name the factory `usesend()`, not `useSend()`: a `use` prefix reads as a React hook and trips the hooks lint
rule.

### D3: Adapters call the provider with `fetch` and bring no SDK

`@relkit/s3` depends only on `relkit` and signs its own requests; adapters are data at authoring time with a
separate `./runtime` export. The email adapters follow it.

| Adapter | Call | Notes |
| --- | --- | --- |
| `@relkit/resend` | `POST https://api.resend.com/emails`, `Idempotency-Key` header | Batch takes up to 100 but no attachments or `scheduled_at` |
| `@relkit/usesend` | `POST {url}/api/v1/emails` (hosted: `app.usesend.com`) | Open source, self-hostable, sends through Amazon SES |
| `@relkit/ses` | `POST https://email.{region}.amazonaws.com/v2/email/outbound-emails`, Signature Version 4 | API v2 `SendEmail`; the adapter signs the request as `@relkit/s3` does, with no AWS SDK |
| built-in local outbox | writes to `.relkit/state` | What `relkit dev` and `@relkit/testing` send to, whatever the entry (D4) |

The research's third row was `@relkit/postmark`: `POST https://api.postmarkapp.com/email`,
`X-Postmark-Server-Token`, with the notes "`MessageStream` option; token `POSTMARK_API_TEST` validates without
delivering". Postmark is prepared and not built (D23), and the row is in its sheet (D24).

Variables each adapter reads: `RESEND_API_KEY` for `resend()`; `USESEND_API_KEY`, and
`USESEND_URL` when self-hosted, for `usesend()`; `SES_REGION`, `SES_ACCESS_KEY_ID` and
`SES_SECRET_ACCESS_KEY` for `ses()`; and, when it is built, `POSTMARK_SERVER_TOKEN` for `postmark()`.
The research listed `EMAIL_FROM` with Resend's variables. RelKit reads it and no adapter does (D11), so the
local outbox and every adapter resolve a sender the same way.
`resend({ from })` sets the default sender for every email, and every adapter takes `from` the same way.
Every adapter also takes `timeout` (D11).

Every variable in that list also has an option that takes a value or an environment binding, and a secret
one only a secret environment binding, so no key is written into the graph, as `@relkit/s3` does: `apiKey` on
`resend()` and `usesend()`, `url` on `usesend()`, and `region` and `credentials` on `ses()`. Revision 5 gave
`resend()` and `usesend()` no option for the key, so a second entry of either could not be written (D2). The
rule holds for every email adapter, built or prepared: each built adapter has a test for it, and each sheet
lists it among its acceptance checks (D24).
`postmark({ messageStream })` names the message stream. The field for each option of `send` is in D24.

Revision 3 sent one email per call and did not use Resend's batch endpoint, which the research recorded for
its limits (no attachments, no `scheduled_at`). Revision 4 makes batch an optional operation of the contract
(D21), and those limits become the value of the adapter's `batch` capability.

### D4: `relkit dev` and tests send to a local outbox

In development an email is rendered, stored under `.relkit/state` and never sent. `@relkit/testing` uses the
outbox too, so a test needs no network.

This is an exception, and the specification says so. Revision 2 based the outbox on a fact that is wrong at
1.0. `providers-local` does hold local buckets, cache and jobs, but only `@relkit/testing` uses them: a
bucket without `storage` fails the check in development with `RELKIT_APP_STORE_REQUIRED`, and
`application-configuration` says "No local provider SHALL stand in for a missing store". The outbox stands
in anyway, for one reason: a missing bucket loses nothing by failing early, and an email that is sent by
accident reaches a real person.

The same reason decides what happens once an entry exists. Revision 4 used the outbox only with no entry, so
adding `email: resend()` made `relkit dev` send real mail. Revision 5 changes that:

| Where | No email entry | An email entry |
| --- | --- | --- |
| `relkit dev` | Local outbox | Local outbox |
| `relkit dev --send-emails` | Fails before start: there is no entry to send through | The entry |
| `@relkit/testing` | Local outbox | Local outbox |
| `relkit build`, `relkit start` and the `relkit docker` image | The check fails | The entry |

- **Real sending from development is asked for on the command line**, with `relkit dev --send-emails`. A
  flag covers one run and cannot be committed by accident, which a configuration key or a line of `.env`
  could be. The Inspector's **Send test** is the other way: one email, behind a confirmation (D18).
- **The outbox stands in for the configured entry.** The client's types are those of the entry's adapter
  (D21), and the outbox holds to them: an operation the adapter does not declare fails with
  `RELKIT_EMAIL_OPERATION_UNSUPPORTED`, and a batch over the adapter's `max` is refused. Development shows
  the errors production would.
- **The entry's variables are not needed by `relkit dev`.** It starts without `RESEND_API_KEY`. With the
  flag, and everywhere else, a missing variable fails startup as it does for any entry.
- **With no entry the outbox declares every capability**, so every operation is there. The errors then
  appear when the entry is added; this is listed under Risks.

What it costs: `relkit dev` uses an S3 or a Redis entry as configured, and it does not use an email entry.
The line `relkit dev` prints at start says where emails go and names the flag.

### D5: The descriptor is a `.ts` file and the template is a `.tsx` file, linked by name

```text
src/
  platform/                 unchanged: no template and no JSX
  templates/                every template of the application, and the pieces they share
    emails/
      order-receipt.tsx     React Email component, found by name
      components/
        email-layout.tsx    shared layout, imported normally
    pdfs/
      invoice.tsx           Takumi component, found by name
      blocks/               pdfcn blocks (D15)
      fonts/                font files (D25)
  services/
    orders/
      emails/
        order-receipt.email.ts      descriptor (data)
      pdfs/
        invoice.pdf.ts              descriptor (data)
      functions/
        send-receipt.function.ts
      service.ts                    unchanged: emails and PDFs are not members
```

`templates/emails/` and `templates/pdfs/` are separate because an email and a PDF can share a name
(`invoice`), and they use different elements.

Revision 2 placed `templates/` inside each service. The owner moved it to `src/templates/` for every layout
(revision 3). A flat-layout application (`src/<name>/service.ts`) keeps its descriptors beside that
`service.ts`, in `src/<name>/emails/` and `src/<name>/pdfs/`, and uses the same `src/templates/`.

In the flat layout a folder under `src` that holds a `service.ts` is a service, so an application can
already have a service named `templates`. The name is not reserved: that would break a 1.0 application that
has neither emails nor PDFs. Instead `relkit add email` and `relkit add pdf` stop before any write when
`src/templates/service.ts` exists, and `relkit check` fails with `RELKIT_TEMPLATES_FOLDER_TAKEN` for an
application that has both that service and an email or a PDF. The message says to rename the service or to
move to the grouped layout with `relkit migrate layout`, which frees `src/templates`.

`relkit migrate layout` leaves `src/templates` where it is and has nothing to rewrite in it: a template
names its descriptor by id (D9) and imports no file of a service. A test covers it (task 3.6).

**The folder does not move when clients arrive.** Web pages and mobile screens are client code. They live
outside `src`, as `web/` does in the fullstack template today, with their own `tsconfig.json`. `src/templates`
holds only what the server renders, and it holds all of it: the templates, the pieces they share, the pdfcn
blocks and the fonts. Nothing of emails or PDFs is in `src/platform`, and the backend's type-check takes
`.tsx` files from `src/templates` only (D16), so a later change that puts client files anywhere else, under
`src` included, edits nothing this change wrote.

Descriptors stay data, like every other RelKit descriptor. The compiler finds them the way it finds a bucket:
by the `define*` call and the file suffix. The discovery table gains
`email: { category: "emails", suffixes: ["email"] }` and `pdf: { category: "pdfs", suffixes: ["pdf"] }`.

### D6: A name resolves in one folder, and is unique in the application

A template name resolves in `src/templates/emails/` for an email and `src/templates/pdfs/` for a PDF, and
nowhere else. There is one place a name can be, so one template cannot shadow another.

How this got here: revision 1 looked in the service and fell back to `src/platform/templates/`, which allowed
shadowing. Revision 2 removed the fallback and resolved a name only inside the descriptor's own service.
Revision 3 keeps the "one place only" rule and makes that place the application, not the service.

What it costs: two descriptors of the same kind with the same file name, in different services, use the same
template. That is the same sharing `template: "…"` gives on purpose, and the props check of D10 fails either
descriptor whose input the template does not accept. A service that wants its own template gives the
descriptor file a different name or sets `template`.

Sharing by accident gets a warning. `relkit add` stops on a taken name (D15), but two descriptors written by
hand shared a template with no message whenever their inputs fit. `relkit check` now warns with
`RELKIT_TEMPLATE_SHARED_BY_NAME` when two or more descriptors reach one template and none of them sets
`template`, and names the descriptors and the template. Setting `template` on the descriptors that share on
purpose, or renaming one file, ends the warning. A descriptor that names another's template with `template`
gets no warning: it said so.

**Only a file directly in the folder is a template.** `src/templates/emails/order-receipt.tsx` is a template
and has the name `order-receipt`. A file in a subfolder is not a template, gets no name and is an ordinary
import. The subfolders hold the pieces templates share: `src/templates/emails/components/` for a layout or
brand components, `src/templates/pdfs/blocks/` for pdfcn blocks (D15) and `src/templates/pdfs/fonts/` for
font files (D25). The CLI writes to those three; a developer can add others.

Revisions 1 to 5 kept the shared pieces in `src/platform/templates/`. That gave the application two folders
named `templates`, one of which held no template, under two names for PDFs (`templates/pdfs` and
`platform/templates/pdf`). It also put React components, copied source and font files into Platform, which
holds the environment contract and configuration. Revision 6 moves them under the one root.

### D7: Emails and PDFs are not members of a service

`DefineServiceOptions` takes only `functions`, `events`, `tasks` and `jobs`. Buckets and caches are discovered
by the compiler and reached through `dependencies`; emails and PDFs do the same:
`dependencies: { emails: { … }, pdfs: { … } }` gives `context.emails.x.send()` and
`context.pdfs.x.render()`. Nothing is added to `service.ts`.

### D8: `defineEmail`

```ts title="src/services/orders/emails/order-receipt.email.ts"
import { defineEmail } from "relkit/emails";
import { z } from "zod";

const orderReceipt = defineEmail({
  id: "orders.receipt",
  input: z.object({
    customerName: z.string(),
    orderId: z.string(),
    totalCents: z.number().int().nonnegative(),
    orderUrl: z.string().url(),
  }),
  subject: ({ orderId }) => `Your receipt for order ${orderId}`,
  // Named inputs for the Inspector and for `relkit check`; the first one loads by default.
  examples: {
    paid: {
      customerName: "Ada",
      orderId: "ord_1042",
      totalCents: 12_500,
      orderUrl: "https://acme.dev/orders/ord_1042",
    },
  },
  // No `template`: this file is order-receipt.email.ts, so it uses templates/emails/order-receipt.tsx.
});

export default orderReceipt;
```

- `input` is a Standard Schema, as in `defineFunction`. It types `subject`, the template's props and `send`,
  and the Inspector turns it into a form.
- `subject`, `from`, `replyTo` accept a value or a function of the input. `from` falls back to the adapter's
  `from`, then `EMAIL_FROM`, which RelKit reads (D11).
- `examples` are named, typed inputs. With none, `relkit check` warns: the Inspector has nothing to preview.
- `connection` is optional and typed to the application's `email` entries.
- `template` is optional. Set it only when the name differs, for example two emails on one template:

```ts title="src/services/orders/emails/order-refund.email.ts"
export default defineEmail({
  id: "orders.refund",
  input: orderReceiptInput,
  subject: ({ orderId }) => `Refund for order ${orderId}`,
  examples: { refunded: { /* … */ } },
  template: "order-receipt",
});
```

### D9: The email template

```tsx title="src/templates/emails/order-receipt.tsx"
import { Button, Heading, Section, Text, type TemplateProps } from "relkit/emails";
import { EmailLayout } from "./components/email-layout.js";

export default function OrderReceipt(props: TemplateProps<"orders.receipt">) {
  return (
    <EmailLayout preview={`Order ${props.orderId} is confirmed`}>
      <Heading className="text-xl">Thanks, {props.customerName}</Heading>
      <Text>
        We received ${(props.totalCents / 100).toFixed(2)} for order {props.orderId}.
      </Text>
      <Section className="mt-6">
        <Button href={props.orderUrl} className="rounded-md bg-black px-4 py-3 text-white">
          View order
        </Button>
      </Section>
    </EmailLayout>
  );
}
```

`TemplateProps<"orders.receipt">` is the input type of the email with that id. It comes from the generated
registry (D10), so the template imports nothing from the service. The shape is written once, in the schema,
the editor reports a wrong prop as it is typed, the ids autocomplete inside the quotes, and an id no email
has is a type error.

Revision 5 wrote `TemplateProps<typeof orderReceipt>` with
`import type orderReceipt from "../../services/orders/emails/order-receipt.email.js"`. That import climbed
out of the templates folder into a service's own files. It was the one import into a service that did not
go through `service.ts`, and `relkit migrate layout` had to rewrite it in every template. With the id there
is no such import, no exception to the boundary rule and nothing to rewrite.

What the id costs: it is a second string beside the template name, so rename and find-references do not
follow it. The editor plugin offers go-to-definition from the id to the descriptor, as it does for a
template name (D10).

```tsx title="src/templates/emails/components/email-layout.tsx"
import { Body, Container, Head, Html, Preview, Tailwind } from "relkit/emails";
import type { ReactNode } from "react";

export function EmailLayout(props: { preview: string; children: ReactNode }) {
  return (
    <Html lang="en">
      <Head>
        <meta name="color-scheme" content="light dark" />
      </Head>
      <Tailwind>
        <Body className="bg-white font-sans">
          <Preview>{props.preview}</Preview>
          <Container className="mx-auto max-w-[560px] p-6">{props.children}</Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
```

### D10: How a name becomes an import

The descriptor carries no import, so the compiler does three things on `relkit dev`, `relkit check` and
`relkit build`:

1. **Resolve.** `emails/<name>.email.ts` → `src/templates/emails/<template ?? name>.tsx`. A missing file is a
   coded error (`RELKIT_EMAIL_TEMPLATE_MISSING`) that names the expected path.
2. **Register names and ids.** Template names, so `template: "…"` autocompletes and a typo is a type error:
   the union holds the name of every file directly in the folder, and no file of a subfolder (D6). In
   revision 2 a type could not say whether a name existed in *this* service, so step 1 had to check it; with
   one folder a registered name always resolves, and step 1 is left with the descriptor that names no
   `template` and has no file of its own name. Descriptor ids, so `TemplateProps<"orders.receipt">` and
   `TemplateFor<"orders.receipt">` find the input type (D9): each id maps to the type of its descriptor,
   through the `import("…")` type the registry already uses for tasks and jobs.

```ts title=".relkit/generated/context-registry.d.ts (addition)"
declare global {
  namespace Relkit {
    interface EmailTemplates {
      "order-receipt": true;
    }
    interface PdfTemplates {
      invoice: true;
    }
    interface Emails {
      "orders.receipt": typeof import("../../src/services/orders/emails/order-receipt.email.js").default;
    }
    interface Pdfs {
      "orders.invoice": typeof import("../../src/services/orders/pdfs/invoice.pdf.js").default;
    }
  }
}
```

3. **Assert props against input and emit the lazy import**, next to the existing `route-module-checks.ts`:

```ts title=".relkit/generated/template-checks.ts (illustrative)"
import type { TemplateFor } from "relkit/emails";
import type OrderReceipt from "../../src/templates/emails/order-receipt.js";

null! as typeof OrderReceipt satisfies TemplateFor<"orders.receipt">;
```

The runtime manifest gets `() => import("…/templates/emails/order-receipt.js")`, so `relkit check` and the
graph never load React, and the production bundle has a static path to follow.

What the strings cost: rename and find-references do not follow a template name or a descriptor id. The
`@relkit/cli/editor` plugin can add go-to-definition for both and a quick fix for an unknown name. Generated
projects already load that plugin, so editor support is available from the start. The plugin stays optional:
the type error for an unknown name or id comes from the registry through plain `tsc`.

PDFs take the same three steps with `pdfs/<name>.pdf.ts` → `src/templates/pdfs/<template ?? name>.tsx` and
`Relkit.PdfTemplates`. The research names only the email error code; the owner decided that PDFs mirror it
with `RELKIT_PDF_TEMPLATE_MISSING`.

`src/templates/` is a new root of the application, beside `src/services`, `src/routes` and `src/platform`. A
file under it imports from other files under `src/templates` and from `src/platform`. It imports nothing
from a service or from `src/routes`, as a value or as a type: a template's props come from the registry by
id (D9), so no import into a service is needed, and the rule has no exception.

### D11: Sending

```ts title="src/services/orders/functions/send-receipt.function.ts"
import { defineFunction } from "relkit/functions";
import orderReceipt from "../emails/order-receipt.email.js";
import invoice from "../pdfs/invoice.pdf.js";

const sendReceipt = defineFunction({
  input: receiptInput,
  output: receiptOutput,
  dependencies: { emails: { orderReceipt }, pdfs: { invoice } },
  handler: async (input, context) => {
    const pdf = await context.pdfs.invoice.render({ orderId: input.orderId, lines: input.lines });

    const sent = await context.emails.orderReceipt.send({
      to: input.customerEmail,
      input: {
        customerName: input.customerName,
        orderId: input.orderId,
        totalCents: input.totalCents,
        orderUrl: `https://acme.dev/orders/${input.orderId}`,
      },
      attachments: [pdf], // a rendered PDF is a valid attachment as is
      idempotencyKey: `receipt/${input.orderId}`,
    });

    return { receiptId: sent.id };
  },
});

export default sendReceipt;
```

The research's client has two methods: `send(options)` returning `{ id }`, and `render(input)` returning
`{ subject, html, text }`. `send` validates the input, renders HTML and text, records a span, and maps
provider failures to one declared error that a handler can `return`, like `receiptStorageUnavailable` today.

Tests get the local outbox: `app.emails.sent()` returns what was rendered and to whom, with no network.

The research shows four options of `send`: `to`, `input`, `attachments` and `idempotencyKey`. The owner added
six for the first version:

| Option | Meaning |
| --- | --- |
| `cc`, `bcc` | Copy recipients. |
| `from`, `replyTo` | Per-call overrides of the descriptor's `from` and `replyTo`. The sender order becomes: the call, the descriptor, the adapter, `EMAIL_FROM`. RelKit reads `EMAIL_FROM` itself, so the order is the same on the local outbox, which has no adapter. |
| `headers` | Custom message headers, such as `List-Unsubscribe`. |
| `tags` | A record of string to string for the provider's analytics. Each provider shapes these differently (Resend takes a list of name and value, Postmark takes `Metadata`), so each adapter maps the record. useSend has no such field, so its adapter drops `tags` (D24). |

The one declared error is exported by RelKit, by the owner's decision: `emailSendFailed`, from
`relkit/emails`. A function lists it under `errors` and returns it, and every adapter maps its failures to it.

A send can also fail with no answer from the provider, which revision 4 left out. `emailSendFailed` carries
a `reason` and a `retryable` flag:

| `reason` | When | `retryable` |
| --- | --- | --- |
| `provider` | The provider answered with an error. The error carries its status. | `true` for a 429 and a 5xx, otherwise `false` |
| `network` | No answer arrived. | `true` |
| `timeout` | No answer arrived in time. | `true` |

Every provider call has a timeout of 30 seconds, which the entry's `timeout` option changes on any adapter,
and RelKit cancels the request through the abort signal of `EmailOperationContext` (D21). RelKit does not
retry. A retry belongs to the job or task that sends, and after a timeout the email may already have gone
out, so a retry is safe only with an `idempotencyKey`. `emailOperationFailed` carries the same two fields.

**A sender on the first send.** A scaffolded email names no sender, and `relkit add email` adds `EMAIL_FROM`
to the environment example with an example value. On the local outbox a send that resolves no sender does
not fail: the email is stored with a placeholder sender and the mark `sender not set`, and the outbox prints
one line that names `EMAIL_FROM`. Through an entry the same send fails with the coded error, before any
request.

Revision 4 adds two options, which makes twelve, and four optional methods on the client. All are specified
in D21 and D22:

| Addition | Meaning |
| --- | --- |
| `scheduledAt` | Send later. Accepted only when the selected adapter declares `schedule`. |
| `provider` | The selected adapter's own options, typed by that adapter (D22). |
| `sendBatch(list)` | Several emails of one descriptor in one provider call. Needs `batch`. |
| `get(id)` | The status of a sent email. Needs `status`. |
| `update(id, { scheduledAt })` | Move a scheduled email. Needs `update`. |
| `cancel(id)` | Stop a scheduled email. Needs `cancel`. |

`get`, `update` and `cancel` fail with a second declared error, `emailOperationFailed`, also exported from
`relkit/emails`.

Revision 5 moves one of the research's four options behind a capability: `idempotencyKey` is accepted only
when the selected adapter declares `idempotency` (D21). The sample above sends through Resend, which does.

### D12: The PDF engine is Takumi

pdfcn is a shadcn-style registry: `shadcn add @pdfcn/takumi/page-header` copies source into the project. It
has 24 components per engine, 20 document blocks (invoices, reports) and 9 themes behind a
`PdfcnThemeProvider`. It is built on Takumi and Forme, not on react-pdf. So the engine choice comes first.

| | Takumi (`takumi-pdf`) | Forme (`@formepdf/react`) | react-pdf (`@react-pdf/renderer`) |
| --- | --- | --- | --- |
| Authoring | HTML elements, CSS, Tailwind `tw` prop | `Document`/`Page`/`View`/`Text`, `StyleSheet`, `tw()` helper | `Document`/`Page`/`View`/`Text`, `StyleSheet` |
| Engine | Rust → WASM, no browser | Rust → WASM, no browser | JavaScript |
| pdfcn components | Yes | Yes | No |
| Version read | 0.18.2 (25 October 2026), four minors in six weeks | 0.25.0 | 4.9.2 (26 November 2026) |
| Runtimes claimed | Node, Bun, Workers, browsers | Node, browser, edge (Bun not stated) | Node 18+; React 16.8 to 19 |
| Extras | Tagged PDF by default, PDF/A and PDF/UA, bookmarks, Factur-X | Forms, QR, barcodes, charts, PDF/A, PDF/UA | PDF/A since 4.9.0; about 2 million weekly downloads |
| Risk | Pre-1.0, CSS subset (no blur or drop shadow) | Pre-1.0, about 230 stars | Largest install base; cannot use pdfcn |

**Takumi is chosen** because pdfcn and one authoring model for emails and PDFs matter most. A published
benchmark of pdfcn on Takumi reports 26 ms warm for a two-page invoice against 236 ms for react-pdf; it is
one author's test and was not reproduced here.

The alternative that was weighed: **react-pdf**, if stability outweighs pdfcn. Choosing it means dropping
pdfcn and planning RelKit-owned components. Forme was not chosen: it shares Takumi's pre-1.0 risk, has the
smaller following and does not state Bun support.

Takumi is pre-1.0 with four minor releases in six weeks, so `takumi-pdf` is pinned to one exact version:
`0.22.2`, the version phase 1 ran on (owner, 12 December 2026). `react-email` takes `^6.11.20`. Only a RelKit
release moves the Takumi pin, after the render tests and the pdfcn block test pass on the new version; an
application updates RelKit, and `relkit check` names the install command for the new pin. No template or
handler changes, because no engine API reaches application code. Fixes inside `react-email` 6 reach an
application without a RelKit release; version 7 comes only through one.

The engine fixes the authoring model, so it cannot be swapped later without rewriting every template.
Splitting descriptor from template limits that rewrite to the `templates/pdfs/` folders; descriptors and call
sites would not change.

### D13: `definePdf`

```ts title="src/services/orders/pdfs/invoice.pdf.ts"
import { definePdf } from "relkit/pdfs";
import { z } from "zod";

const invoice = definePdf({
  id: "orders.invoice",
  input: z.object({
    orderId: z.string(),
    lines: z.array(z.object({ name: z.string(), cents: z.number().int() })),
    // Optional. The Inspector's light/dark toggle drives a field with this name.
    theme: z.enum(["light", "dark"]).default("light"),
  }),
  size: "a4",
  filename: ({ orderId }) => `invoice-${orderId}.pdf`,
  examples: {
    twoLines: {
      orderId: "ord_1042",
      lines: [
        { name: "Keyboard", cents: 9_900 },
        { name: "Shipping", cents: 2_600 },
      ],
    },
  },
  // No `template`: uses templates/pdfs/invoice.tsx.
});

export default invoice;
```

A PDF's theme is an input field, not a second `render` argument. A template is a component whose props are
the input, so a theme that reaches the template has to be part of the input. The Inspector's toggle drives a
field named `theme` when the schema has one.

`input`, `examples` and `template` follow the rules of D8. `size` names the page size and `filename` is a
value or a function of the input. A PDF has no provider and so no `connection`.

### D14: The PDF template and what `render` returns

```tsx title="src/templates/pdfs/invoice.tsx"
import { PageNumber, TotalPages, type TemplateProps } from "relkit/pdfs";

export default function Invoice(props: TemplateProps<"orders.invoice">) {
  const dark = props.theme === "dark";
  return (
    <main tw={dark ? "bg-zinc-950 p-10 text-zinc-50" : "bg-white p-10 text-zinc-900"}>
      <h1 tw="text-2xl font-semibold">Invoice {props.orderId}</h1>
      <table tw="mt-6 w-full">
        <tbody>
          {props.lines.map((line) => (
            <tr key={line.name}>
              <td>{line.name}</td>
              <td tw="text-right">${(line.cents / 100).toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

// Optional named exports; each receives the same props and repeats on every page.
export function Footer() {
  return (
    <div tw="flex w-full justify-center text-[10px] text-gray-500">
      Page <PageNumber /> of <TotalPages />
    </div>
  );
}
```

`relkit/pdfs` exports its own `TemplateProps` and `TemplateFor`, which take a PDF's id and read
`Relkit.Pdfs`. The generated assertion for a PDF (D10) imports `TemplateFor` from `relkit/pdfs`, so a
project with PDFs and no emails needs nothing from `relkit/emails` or `react-email`.

`context.pdfs.invoice.render(input)` returns `{ bytes, filename, contentType }`. That object is a valid email
attachment, and it goes into a bucket with the existing client:

```ts
const pdf = await context.pdfs.invoice.render({ orderId, lines });
await context.buckets.receipts.put(pdf.filename, pdf.bytes, { contentType: pdf.contentType });
```

### D15: pdfcn inside RelKit

`relkit add pdf invoice` scaffolds the descriptor and the template and, the first time, installs the engine
and edits `tsconfig.json`. `relkit add pdf-block invoice-minimal` runs the shadcn registry for
`@pdfcn/takumi/invoice-minimal` and places the files under `src/templates/pdfs/blocks/`, where any PDF
template can import them. A file in that subfolder is not a template and gets no name (D6). Copied files are
the developer's to edit, and upstream fixes do not arrive on their own.

A block is written against a Takumi version, and `takumi-pdf` is pinned exactly (D12). The CLI therefore
records, beside the pin, the revision of the pdfcn registry its blocks come from, and `relkit add pdf-block`
fetches that revision and never the latest. The two move together in one RelKit release. The site serves
only the latest, but the built registry is committed in the pdfcn repository, so the revision is a commit
and the CLI reads `https://raw.githubusercontent.com/shadcn-labs/pdfcn/<commit>/apps/web/public/r/{name}.json`
(task 1.5). The CLI fetches the item and its `registryDependencies` itself and writes every file under
`src/templates/pdfs/blocks/`, rewriting the imports, because the shadcn CLI writes into `src/components`,
`src/lib` and `src/types`. pdfcn builds its blocks against an older `takumi-pdf`, so a test renders every
block the command offers, at the recorded commit and the pin, in each release that moves either.

`relkit add email <name>` does the same for an email: the descriptor, the template and, the first time, the
engine and the `tsconfig.json` edits. Both commands write the descriptor into the selected service and the
template into `src/templates/emails/` or `src/templates/pdfs/`.

The research does not say how an application gets its `providers.email` entry. The owner decided on a flag,
as `relkit add cache --provider redis` and `relkit add bucket --provider s3` work today:
`relkit add email <name> --provider resend|usesend|ses` adds the entry, its package and its variables
to the environment example when no email entry exists, and reuses one that does. Without the flag the
application has no entry, which is enough for `relkit dev` (D4). With or without it, the first
`relkit add email` adds `EMAIL_FROM` to the environment example (D11). The values come from one table of shipped adapters in the CLI, so an
adapter that ships later is one row (D23).

### D16: `tsconfig.json` gets three edits, and no loader is added

The generated `tsconfig.json` has no `jsx` option, includes only `src/**/*.ts`, and lists the two generated
files under `files`. `relkit add email` and `relkit add pdf` make three edits: `"jsx": "react-jsx"`,
`src/templates/**/*.tsx` under `include`, and `.relkit/generated/template-checks.ts` under `files`, beside
`route-module-checks.ts`. Revision 1 named one edit and revision 2 two. Without the third the props check of
D10 never runs under `tsc`. The generator writes `template-checks.ts` whenever `tsconfig.json` lists it,
empty when no descriptor is left, so the listed file always exists.

The pattern is `src/templates/**/*.tsx`. Revisions 2 to 5 added `src/**/*.tsx`, which hands the backend's
type-check every `.tsx` file that is ever put under `src`. The backend program has no DOM types and compiles
JSX for React on the server, so a client file there, a page or a React Native screen, would fail it, and
narrowing the pattern then would mean an edit to every project that has an email. All the JSX this change
adds is under `src/templates` (D5), so the narrow pattern covers it.

A template is JSX, so `tsc` also needs React's types. The first add installs `@types/react` as a
development dependency.

A developer can write a descriptor and a template by hand and skip all of this. `relkit check` then reports
`RELKIT_TEMPLATE_TSCONFIG` and names each missing setting, so the gap is one message and not a page of JSX
errors. It reports three things: `jsx` is not `react-jsx`, a template of the application is not among the
files `tsconfig.json` includes, or `template-checks.ts` is not under `files`. It asks whether the templates
are included and does not look for one pattern, so a project that includes them another way passes, and the
pattern the CLI writes can change later without failing a project.

In the fullstack template `web/tsconfig.json` extends the root file and sets its own `include`, but no
`files`. If it inherits `files`, the web type-check also reads `template-checks.ts`, and through it every
template, under the web's JSX and DOM settings. That is not confirmed (task 1.13). If it happens and a
template fails there, the web configuration gets its own `files` in this change.

The compiler and the Node TypeScript hooks already handle `.tsx`, so no new loader is added.

### D17: The engines are optional peers

`relkit` core has no React dependency, and schema libraries are optional peers. `react`, `react-email` and
`takumi-pdf` become optional peers that the `add` commands install. An application that defines no email and
no PDF installs none of them.

`react-email` 6 needs `react-dom` beside `react` (task 1.1): it declares it as a peer, and its renderer loads
`react-dom/server`. The first `relkit add email` installs it with `react`, and the missing-engine diagnostic
names it.

`relkit build` keeps `takumi-pdf` out of the server bundle and lists it, at the pin, in the build's
`package.json`, the way it already treats the HTTP transport packages (`HTTP_TRANSPORT_REQUIREMENTS`) and
`@relkit/langchain`. Bundled, the package cannot find its WASM: `bun build` fails to write it beside
`--outfile`, and the esbuild and `bun build --target=node` output read it from a path that no longer exists
(task 1.2). Installed, the package reads the file from its own folder. The owner chose this over loading the
WASM through `takumi-pdf/no-init` on 12 December 2026.

A project can have `react` already: the fullstack template has it for its web client, with `@types/react`.
The first add keeps the version the project has and installs only what is missing, so the server's emails
and the web client render with one React. If that version is outside the range the engine accepts, the add
stops before any write and names both versions; it does not change `react` under a client.

### D18: The Inspector gets two pages and three actions

Two entries under **Runtime**: **Emails** and **PDFs**. Both list descriptors from the graph and open a detail
page with three panes.

| Pane | Emails | PDFs |
| --- | --- | --- |
| Input | `SchemaForm` from `input`, an example picker, re-render on change | Same |
| Preview | HTML in a sandboxed `iframe srcdoc`; tabs for HTML, plain text, source; subject, from and size above | Rendered bytes in the existing `<object>` blob viewer, with page count and file size |
| Light/dark | Sets the frame's colour scheme and adds an inversion emulation, labelled as an emulation | Sets the input's `theme` field and re-renders when the schema has one; otherwise only the viewer chrome changes |
| Responsive | Width presets 375, 600 and full, plus a drag handle | Fit-to-width zoom and page-size presets (A4, Letter); a preset other than the descriptor's size is a preview override |
| Actions | **Send test** (recipient, confirmation dialog, configured entry or outbox); **Outbox** tab with each sent mail's rendered body | **Download** |
| Source | Links to the descriptor and to the resolved template file | Same |

The research listed a second PDF action, **Save to bucket**. The owner dropped it: it would write the rendered
file into one of the application's buckets as a test convenience, the Inspector can only read buckets today,
Download already gives the file, and a handler stores a PDF with `context.buckets.x.put` (D14). The Inspector
gets no bucket write action.

Two limits to state in the UI:

- An email's dark preview shows what a client that honours `prefers-color-scheme` or inverts colours would
  do. It cannot promise what Gmail or Outlook render.
- A PDF has a fixed page. "Responsive" means the viewer scales and the page size can change; the content does
  not reflow like HTML.

Bridge side: three actions (`email.render`, `email.send`, `pdf.render`) beside `function.invoke`. Rendering
runs in the application process, so the preview is what production produces, and a saved template re-renders
through the existing development reload. Previews respect `maxPreviewBytes`.

The research says `email.send` is refused unless the bridge is enabled, which is off in production by
default. Every action arrives through the bridge, so that sentence refuses nothing on its own. The rule is
written as two: where the bridge is disabled there is no `email.send`, and where it is enabled `email.send`
is refused unless its input carries the confirmation the dialog gives.

Four points the review of revision 4 raised:

- **The Letter preset is a preview override.** `render(input)` takes no size; the size is the descriptor's.
  `pdf.render` takes an optional `size` that only the Inspector passes, and the page labels a preset other
  than the descriptor's as a preview that the application does not produce.
- **Send test** sends through the configured entry when there is one and its variables are set, and to the
  local outbox otherwise. The dialog names which before the developer confirms. It is the one way an email
  leaves `relkit dev` without `--send-emails` (D4).
- **The Outbox tab** lists what the local outbox holds, which under D4 is every email `relkit dev` sent. A
  test that went through an entry is also stored in the outbox, marked with the entry's key, so the tab
  lists it too. An application started outside `relkit dev` has no outbox, and the tab says so.
- **Read API.** Beside the actions, the pages read two things from the Inspector API, both read-only: the
  emails and PDFs of the graph (id, service, source file, resolved template file, input schema and the
  examples in declared order), and the outbox (each stored email with its status, its time and its rendered
  body).

The pages reuse four things the Inspector has: `SchemaForm`, the theme store, the confirmation dialog and the
bucket `PdfPreview`.

### D19: Both features start in Labs

A new descriptor kind and a new provider family start in Labs, from an approved OpenSpec change. `relkit/emails`,
`relkit/pdfs`, `relkit/emails/provider`, `@relkit/resend`, `@relkit/usesend` and `@relkit/ses` carry the
`@experimental` tag, their pages carry the Labs badge, and the maturity table lists them as Labs. Moving them
to Core is a later change. `provider-authoring-kit` makes the provider contract Core; the email adapter
contract is the exception while emails are Labs, and the guide says so.

### D20: Email adapters share a public conformance suite

`@relkit/testing` has public conformance suites for buckets, cache and agents, and `provider-authoring-kit`
asks that an adapter written outside the core team can be tested like a first-party one. The research names
no suite for email. The owner decided that this change adds one: Resend, useSend, Amazon SES and the local
outbox all pass it, and a third-party email adapter can run it.

The suite follows the adapter's declared capabilities. `send` is always tested. The cases for `sendBatch`,
`get`, `update`, `cancel`, `scheduledAt` and the idempotency key run when the adapter declares the
capability, and one case fails an adapter that declares an operation and does not implement it, or
implements one it does not declare. The local outbox and the starter declare everything, so every case runs
in RelKit's own tests whatever the three adapters support. One case aborts a call and expects the adapter to
stop, so a timeout reaches the handler as `emailSendFailed` with the reason `timeout` (D11).

### D21: One base contract for every email adapter, with optional operations

The owner asked for a base that every provider builds on: it exposes the core methods, each provider lines
its API up with them, and a provider can go further. RelKit's cache providers already have that shape.
`CacheProvider` in `relkit/cache` has required methods and optional ones, and a provider switches an optional
one on with a capability (`capabilities: { increment: true }`). Email gets the same, as an interface to
implement and not a class to inherit from.

RelKit keeps everything that is the same for every provider: validating the input, rendering HTML and text,
resolving the sender, the span, and mapping failures to the declared errors. An adapter receives a finished
message and makes the provider's calls. A third-party adapter therefore cannot change the common path.

The contract is published from a new entry, `relkit/emails/provider`, which loads no module of `react` or
`react-email`, so an adapter's runtime stays free of the engine.

```ts title="relkit/emails/provider"
/** A rendered email, ready for a provider. `Extras` is the adapter's own options. */
export interface EmailMessage<Extras = never> {
  readonly from: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly replyTo?: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly tags: Readonly<Record<string, string>>;
  readonly attachments: readonly EmailAttachment[];
  readonly idempotencyKey?: string;
  readonly scheduledAt?: Date;
  readonly provider?: Extras;
}

/** What every email adapter implements. Only `send` is required. */
export interface EmailProvider<Extras = never> {
  send(message: EmailMessage<Extras>, context: EmailOperationContext): Promise<{ readonly id: string }>;
  sendBatch?(
    messages: readonly EmailMessage<Extras>[],
    context: EmailOperationContext,
  ): Promise<readonly EmailBatchResult[]>;
  get?(id: string, context: EmailOperationContext): Promise<EmailStatus>;
  update?(
    id: string,
    change: { readonly scheduledAt: Date },
    context: EmailOperationContext,
  ): Promise<{ readonly id: string }>;
  cancel?(id: string, context: EmailOperationContext): Promise<{ readonly id: string }>;
}
```

The entry also exports `EmailAttachment`, `EmailBatchResult`, `EmailStatus`, `EmailCapabilities`,
`EmailOperationContext` (the abort signal and the entry's key) and `EmailProviderError`, the error an adapter
throws with the provider's status so RelKit can map it.

**Capabilities.** An adapter's descriptor declares what it can do, as data with literal types, so the
compiler and `tsc` both see it without loading the runtime. The data rides in the adapter's `behavior`
value, which the provider protocol already types literally (`ProviderBehavior<Value>`), so the protocol
gains no field. `Extras` (D22) is a type with no value to carry it, and the email factories return their
adapter with a type-only marker for it. Whether the type of the configuration, the selection rule and the
client's type line up under plain `tsc` is not proven; task 1.11 builds the smallest case before phase 2.
In the provider protocol the word capability means `email`. In this design, "capability" on its own means
one of the six below:

| Capability | Switches on | Value |
| --- | --- | --- |
| `schedule` | `scheduledAt` on `send` | `true` |
| `update` | `update(id, { scheduledAt })` | `true` |
| `cancel` | `cancel(id)` | `true` |
| `status` | `get(id)` | `true` |
| `batch` | `sendBatch(list)` | `{ max, attachments, schedule }`: the most messages per call, and whether a batch item may carry attachments or `scheduledAt` |
| `idempotency` | `idempotencyKey` on `send`, which the provider deduplicates on | `true` |

**What a handler sees.** `context.emails.<name>` always has `send` and `render`. It has `sendBatch`, `get`,
`update` and `cancel` only when the adapter of the entry the email selects declares them, and `send` accepts
`scheduledAt` only with `schedule` and `idempotencyKey` only with `idempotency`. Using one the adapter lacks
is a type error from the generated registry,
with plain `tsc`. A call that reaches the runtime anyway (a cast, or JavaScript) fails with
`RELKIT_EMAIL_OPERATION_UNSUPPORTED`, which names the operation, the entry and the adapter. `relkit check`
does not read handler bodies, so the type error is the early signal, not a check diagnostic.

**The type error says why.** If the member were left out of the client's type, the error would read
"Property `cancel` does not exist", which says nothing about adapters, and it would appear the day an entry
is added or swapped. So an operation the adapter lacks stays on the client, typed as a message and not as a
function, and an option the adapter lacks stays on `send`, typed as a message and not as its value.
`defineApp` already does this for a bare connection: `NamedEntriesRequired` in `app-provider.types.ts` is a
type whose one property name is the sentence to show. Here the sentence names the entry, the adapter and
the capability, for example `providers.email (ses) does not support cancel`, and `tsc` prints it in the
error on `cancel`.

What it costs: the editor's completion list shows `cancel` on a client that cannot cancel, and the error
appears on use. Whether `tsc` prints the sentence in a form a developer can read, for a call and for an
option, is not proven; task 1.11 tries both. If it does not, the member is left out as in revision 5 and
the plain error stays.

```ts
const sent = await context.emails.trialEnding.send({
  to: input.email,
  input: { name: input.name },
  scheduledAt: input.trialEndsAt, // needs `schedule`
});

await context.emails.trialEnding.update(sent.id, { scheduledAt: input.newEnd }); // needs `update`
await context.emails.trialEnding.cancel(sent.id); // needs `cancel`
const status = await context.emails.trialEnding.get(sent.id); // needs `status`

const results = await context.emails.orderReceipt.sendBatch(
  orders.map((order) => ({ to: order.email, input: order.receipt })),
); // needs `batch`
```

- **`id` is the adapter's handle.** It is an opaque string the adapter chooses, and it has to be enough for
  that adapter's own `get`, `update` and `cancel`. Most providers return a message id; an adapter whose
  provider cancels by another key (SendGrid cancels by batch id) encodes what it needs in the `id`.
- **`scheduledAt`** is a `Date` or an ISO 8601 string. How far ahead a provider accepts is the provider's
  rule; a refusal is `emailSendFailed`.
- **`get`** returns `{ id, status, scheduledAt?, providerStatus }`. `status` is one of `scheduled`, `queued`,
  `sent`, `delivered`, `bounced`, `complained`, `canceled`, `failed` and `unknown`; each adapter maps its
  provider's values and keeps the provider's own word in `providerStatus`.
- **`sendBatch`** renders every item, makes one provider call, and returns one result per item in the order
  given: `{ id }` or `{ error }` with the provider's status. A list longer than `max`, or an item that
  carries what the adapter's batch does not take, is refused before any request; the item's type drops
  those options too, so it is a type error first. A call the provider refuses as a whole is
  `emailSendFailed`.
- **Failures.** `send` and `sendBatch` map to `emailSendFailed`, as before. `get`, `update` and `cancel` map
  to a second declared error, `emailOperationFailed`, which carries the operation, the entry's key and the
  provider's status (for example, cancelling an email that has already gone out).
- **`idempotencyKey` follows `idempotency`.** Revision 4 accepted the key on every adapter and passed it on
  only where the provider takes one. A handler that sent through Amazon SES could then believe a retry was
  safe when it was not, and nothing said so. The key is now typed like `scheduledAt`: accepted where the
  adapter declares `idempotency`, a type error elsewhere, and `RELKIT_EMAIL_OPERATION_UNSUPPORTED` if it
  reaches the runtime anyway. The research's own words were that the key reaches the provider "where the
  provider supports one".
- **A call with no answer.** A network failure and a timeout map to the same two declared errors, with a
  `reason` and a `retryable` flag (D11). An adapter honours the abort signal of `EmailOperationContext`.

**The local outbox implements every operation**, so development and tests exercise the whole contract. A
scheduled email is stored with the status `scheduled` and is never delivered; `update` moves its time,
`cancel` marks it `canceled`, and `app.emails.sent()` shows the status and the time. With no email entry the
outbox declares every capability and the client has every operation. With an entry, the types are those of
the entry's adapter, and the outbox holds to them in development and in tests (D4).

### D22: Provider-only options go in one typed field

A provider has options the shared contract does not name: an Amazon SES configuration set, a Postmark message
stream, a SendGrid IP pool. They do not join the shared options, where they would mean nothing to the other
providers. `send` and `sendBatch` take one field, `provider`, whose type is the `Extras` of the selected
entry's adapter:

```ts
await context.emails.orderReceipt.send({
  to: input.customerEmail,
  input: receipt,
  provider: { configurationSet: "receipts" }, // typed by ses(); an error with resend()
});
```

An adapter that declares no extras has no `provider` field, so passing one is a type error. RelKit passes the
value to the adapter untouched and the local outbox records it. The field is the escape hatch that lets an
adapter extend the base without a change to RelKit.

### D23: Seven providers: three built in this change, four prepared

The owner named eight providers and asked that three be built now and the others be ready for any
contributor to build later.

| Provider | Package | Factory | In this change |
| --- | --- | --- | --- |
| Resend | `@relkit/resend` | `resend()` | Built |
| useSend | `@relkit/usesend` | `usesend()` | Built |
| Amazon SES | `@relkit/ses` | `ses()` | Built |
| Postmark | `@relkit/postmark` | `postmark()` | Prepared |
| SendGrid | `@relkit/sendgrid` | `sendgrid()` | Prepared |
| Mailgun | `@relkit/mailgun` | `mailgun()` | Prepared |
| Brevo | `@relkit/brevo` | `brevo()` | Prepared |
| Loops | none | none | Dropped |

**Loops is dropped.** Its transactional call (`POST https://app.loops.so/api/v1/transactional`) takes
`email`, `transactionalId`, `dataVariables` and `attachments`, and nothing else: no sender, subject, HTML,
text, copy recipients, headers or tags. The email is a template stored in Loops, in Loops' own format, and
the call returns no message id. RelKit renders the email itself, so a Loops adapter cannot implement the
contract. The research raised this as a question and the owner dropped Loops on 11 December 2026. No package
name is reserved and no sheet is written.

Amazon SES moves from a non-goal into this change, and Postmark moves from built to prepared. Everything the
research recorded about Postmark is kept in its sheet (D24).

"Prepared" means that a contributor needs no design decision and no research to start:

1. The base contract of D21 and the conformance suite of D20 are public and do not depend on any provider.
2. An **email provider starter** in `templates/`, beside `templates/provider-starter`: an in-memory email
   adapter with both entries, every operation of the contract, and the conformance suite wired in. It builds,
   tests and packs as it is.
3. A **contributor guide**, "Author an email adapter", beside "Author a provider" and "Author an agent
   adapter": copy the starter, map the fields, give every variable an option (D3), declare the capabilities,
   run the suite, add the adapter to the CLI's table, write its page, add the changeset.
4. An **adapter sheet** for each of the four under `docs/specs/email-adapters/`: the package, the factory, the
   adapter id, the variables, the endpoint and authentication, the field for each option of `send`, the
   capabilities with the endpoint behind each, the limits, the known traps and the checks that accept it. The
   names in the table above are fixed, so two contributors do not pick different ones.
5. The CLI reads its `--provider` values from one table of shipped adapters, so a new adapter is one row.

An adapter that is not built is not published as an empty package, and `--provider` does not list it. Each of
the four ships in its own later change or pull request against its sheet; none of them is a task of this
change.

An adapter outside the repository follows the same guide, publishes as `relkit-<name>` or
`@<scope>/relkit-<name>`, and is added to `providers` by hand.

### D24: The three adapters and the four sheets

Every fact in this section was read from the provider's API reference on 11 December 2026 and none was run.
Task 1.10 read every row again on 12 December 2026 and corrected it here; each fact, its link and the
corrections are in `evidence/provider-research.md`. "Not confirmed" marks what no page states.

**Capabilities.** What each adapter declares, or will declare when it is built:

| Adapter | `schedule` | `update` | `cancel` | `status` | `batch` | `idempotency` |
| --- | --- | --- | --- | --- | --- | --- |
| Local outbox | yes | yes | yes | yes | yes, any size | yes |
| Resend | yes, up to 30 days | yes | yes | yes | `max` 100, no attachments, `scheduledAt` allowed | yes, kept 24 hours |
| useSend | yes, limit not confirmed | yes | yes | yes | `max` 100, attachments and `scheduledAt` allowed | yes, kept 24 hours |
| Amazon SES | no | no | no | no | no | no |
| Postmark | no | no | no | yes | `max` 500, attachments allowed | no |
| SendGrid | yes, up to 72 hours | no | yes, by batch id | no in its first version | no | no |
| Mailgun | yes, 3 or 7 days by plan | no | no | no in its first version | no | no |
| Brevo | yes, up to 72 hours (stated on the guide, not the reference) | no | yes | yes | `max` 1000 (2000 recipients per call), no attachments, no `scheduledAt` | a UUID in the body's `headers`, kept 30 minutes; a single send shows it only in an example |

Three "no" entries are choices and not gaps of the provider:

- **Batch means different messages in one call.** SendGrid personalizations, Mailgun recipient variables and
  Amazon SES `SendBulkEmail` share one body across the call. RelKit renders each email on its own, so none
  of them can carry a RelKit batch.
- **Amazon SES status.** `GetMessageInsights` returns events for a message, is limited to one call per
  second, and may need Virtual Deliverability Manager (not confirmed). The adapter does not declare `status`.
- **Mailgun cancel.** The only delete removes every scheduled message of the domain, so it is not `cancel(id)`.

The research recorded that Resend's batch takes "no attachments or `scheduled_at`". Resend's pages now say
each batch email can be scheduled on its own; attachments are still refused.

**The three built adapters.** The provider's field for each option of `send`:

| Option | Resend | useSend | Amazon SES (`SendEmail`, `Content.Simple`) |
| --- | --- | --- | --- |
| Call | `POST https://api.resend.com/emails` | `POST {url}/api/v1/emails`, hosted at `app.usesend.com` | `POST https://email.{region}.amazonaws.com/v2/email/outbound-emails` |
| Authentication | `Authorization: Bearer`, `RESEND_API_KEY`; a `User-Agent` header is required, or the answer is 403 | `Authorization: Bearer`, `USESEND_API_KEY` | Signature Version 4, signed by the adapter; `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY`, `SES_REGION`; an optional session token in `X-Amz-Security-Token` |
| `from` | `from` | `from` | `FromEmailAddress` |
| `to`, `cc`, `bcc` | `to` (at most 50), `cc`, `bcc` | `to`, `cc`, `bcc` | `Destination.ToAddresses`, `CcAddresses`, `BccAddresses` (50 in all) |
| `replyTo` | `reply_to` | `replyTo` | `ReplyToAddresses` |
| `subject`, HTML, text | `subject`, `html`, `text` | `subject`, `html`, `text` | `Subject.Data`, `Body.Html.Data`, `Body.Text.Data` |
| `headers` | `headers`, an object | `headers`, an object of strings | `Headers`, a list of `Name` and `Value`, at most 15 |
| `tags` | `tags`, a list of `name` and `value`; ASCII letters, digits, `_` and `-`, at most 256 characters | no field; the adapter drops `tags` | `EmailTags`, a list of `Name` and `Value`, with the same characters |
| `attachments` | `attachments` with `content` in Base64 and `filename`; 40 MB per email after encoding | `attachments` with `filename` and `content` in Base64, at most 10, and no content-type field | `Attachments` with `FileName`, `RawContent` and `ContentType`; 40 MB per message |
| `idempotencyKey` | `Idempotency-Key` header, up to 256 characters | `Idempotency-Key` header, 1 to 256 characters | none |
| `scheduledAt` | `scheduled_at`, ISO 8601 | `scheduledAt`, ISO 8601 with an offset; no furthest time is documented | none |
| Id returned | `id` | `emailId` | `MessageId` |
| `sendBatch` | `POST /emails/batch` | `POST /api/v1/emails/batch` | none |
| `get` | `GET /emails/{id}`, read `last_event` (it can be `null`) | `GET /api/v1/emails/{id}`, read the latest of `emailEvents` by `createdAt`; the answer has no `latestStatus` | none |
| `update` | `PATCH /emails/{id}` with `scheduled_at` | `PATCH /api/v1/emails/{id}` with `scheduledAt`, only while the email is `SCHEDULED` | none |
| `cancel` | `POST /emails/{id}/cancel` | `POST /api/v1/emails/{id}/cancel`, only while the email is `SCHEDULED` | none |
| Options | `apiKey`, `from`, `timeout` | `apiKey`, `url`, `from`, `timeout` | `region`, `credentials`, `from`, `timeout`, `configurationSet` |
| `provider` extras | none | none | `configurationSet`, sent as `ConfigurationSetName` |

Status mapping for `get`:

| RelKit status | Resend `last_event` | useSend event |
| --- | --- | --- |
| `scheduled` | `scheduled` | `SCHEDULED` |
| `queued` | `queued`, `delivery_delayed` (a temporary delivery problem; the email is still on its way) | `QUEUED`, `DELIVERY_DELAYED` |
| `sent` | `sent` | `SENT` |
| `delivered` | `delivered`, `opened`, `clicked` | `DELIVERED`, `OPENED`, `CLICKED` |
| `bounced` | `bounced` | `BOUNCED` |
| `complained` | `complained` | `COMPLAINED` |
| `canceled` | `canceled` | `CANCELLED` |
| `failed` | `failed`, `suppressed` | `FAILED`, `REJECTED`, `RENDERING_FAILURE`, `SUPPRESSED` |

Notes on the three:

- **Resend** answers 429 over 10 requests a second for the team. A reused key with a different body is 409.
- **Resend**'s batch takes `scheduled_at` per item and refuses attachments; its OpenAPI file types an item
  with `attachments`, and the adapter follows the prose. A null `last_event` maps to `unknown`.
- **useSend**'s self-hosted base is `{url}/api/v1`, read from the SDK source. `update` and `cancel` on an
  email that is no longer `SCHEDULED` answer 400, which maps to `emailOperationFailed`. Its rate limits and
  attachment size are not documented.
- **Amazon SES** has no SDK in the adapter. The signing service name is `ses`, read from
  `@aws-sdk/client-sesv2` (`defaultSigningName`); no AWS documentation page states it. A new account is in the sandbox: 200 emails a day, one a second, verified
  recipients only. The FIPS and dual-stack hosts are not offered in the first version. A subject outside
  7-bit ASCII needs RFC 2047 encoding, which the adapter does. `credentials` is an access key, a secret key
  and an optional `sessionToken`, each a secret environment binding, as `@relkit/s3` takes them. The
  adapter does not read the AWS credential chain: no instance role and no web identity. An application on a
  role passes the three values the role gives it.

**The four sheets.** Task 5.9 writes each as a file under `docs/specs/email-adapters/`. The names are fixed
here. Every sheet ends with the same acceptance checks: the email conformance suite passes; a stub test
covers each mapped field and each declared operation; no provider SDK is a dependency; startup names a
missing variable; every variable the adapter reads has an option that takes an environment binding, so two
entries of it can be configured (D2); the adapter has its row in the CLI's table, its documentation page
with a capability table, its Labs entry in the maturity table and a changeset. The options for the
variables are fixed here with the other names: `serverToken` on `postmark()`, `apiKey` on `sendgrid()`,
`mailgun()` and `brevo()`, and `domain` on `mailgun()`.

*Postmark* (`@relkit/postmark`, `postmark()`, adapter id `postmark`, `POSTMARK_SERVER_TOKEN`)

- Call: `POST https://api.postmarkapp.com/email`, header `X-Postmark-Server-Token`, JSON.
- Fields: `From`, `To`, `Cc`, `Bcc` and `ReplyTo` as comma-separated strings (50 recipients in all),
  `Subject`, `HtmlBody`, `TextBody`, `Headers` as a list of `Name` and `Value`, `Attachments` with `Name`,
  `Content` in Base64 and `ContentType`. `tags` maps to `Metadata` (at most 10 fields, key up to 20
  characters, value up to 80).
- Returns `MessageID`. 10 MB per message after encoding.
- `sendBatch`: `POST /email/batch`, up to 500 messages and 50 MB. The answer is a success status even when
  single messages fail, so the adapter reads each item's `ErrorCode`.
- `get`: `GET /messages/outbound/{id}/details`; `Status` is `Sent`, `Processed` or `Queued`, with
  `MessageEvents` for `Delivered` and `Bounced`.
- No idempotency key: Postmark's support article says so. No page shows scheduling; its absence is not
  stated on a Postmark page.
- `Tag`, one string, exists beside `Metadata`. Outbound details expire after the retention period (45 days
  by default).
- Option and extra: `messageStream`, sent as `MessageStream`. The research's sample is
  `postmark({ messageStream: "outbound" }); // POSTMARK_SERVER_TOKEN`.
- From the research: the token `POSTMARK_API_TEST` validates a request without delivering, so one check by
  hand needs no account.

*SendGrid* (`@relkit/sendgrid`, `sendgrid()`, adapter id `sendgrid`, `SENDGRID_API_KEY`)

- Call: `POST https://api.sendgrid.com/v3/mail/send`, `Authorization: Bearer`, JSON. The European host is
  `api.eu.sendgrid.com`, as a `region` option.
- Fields: one entry of `personalizations` with `to`, `cc` and `bcc`; `from`; `reply_to`; `subject`;
  `content` with a `text/plain` and a `text/html` part; `headers`; `attachments` with `content` in Base64,
  `filename` and `type`. `tags` maps to `custom_args`. 30 MB per email.
- Returns 202 with no body. The message id is the `X-Message-ID` response header, which only the glossary
  page documents.
- `scheduledAt`: `send_at`, Unix seconds, at most 72 hours ahead.
- `cancel`: by batch id only. The adapter asks for a batch id (`POST /v3/mail/batch`) before a scheduled
  send, sends with `batch_id`, and returns an `id` that carries it. Cancel is
  `POST /v3/user/scheduled_sends` with `status: "cancel"`. A cancel less than 10 minutes before the time is
  not guaranteed, and a repeated cancel is a 400.
- No `update`: a scheduled send can be cancelled or paused, not moved.
- Status lookup needs a paid add-on or the Logs API. The full message id begins with the `X-Message-ID`
  (a SendGrid support article matches it as a prefix in Email Activity); how to reach the Logs API's
  `sg_message_id` from it is not documented. No idempotency key is documented.
- Extras worth offering: `ipPoolName`, `asm` (unsubscribe group), `categories`.

*Mailgun* (`@relkit/mailgun`, `mailgun()`, adapter id `mailgun`, `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`)

- Call: `POST https://api.mailgun.net/v3/{domain}/messages`, HTTP Basic with the user `api`,
  `multipart/form-data`. The European host is `api.eu.mailgun.net`, as a `region` option.
- Fields: `from`, `to`, `cc`, `bcc`, `subject`, `html`, `text`, `attachment` as file parts, `h:<Name>` for
  each header. The reply address goes in `h:Reply-To`, as Mailgun's SDK documents. `tags` maps to `v:<key>`
  variables, because `o:tag` takes plain strings, at most 3 per message, ASCII, 128 characters each. 25 MB
  per message, and the `o:`, `h:`, `v:` and `t:` options together at most 16 KB.
- Returns `id`.
- `scheduledAt`: `o:deliverytime`, an RFC 2822 date, up to 3 days ahead, or 7 with a plan that stores
  7 days or more; a domain's `message_ttl` overrides both.
- No `update`, no `cancel` for one message and no idempotency key. A lookup by id exists (the Logs API
  with a `message_id` filter; the older Events API is deprecated), but the first version does not declare
  `status`.
- The body is a form and not JSON, so the starter's JSON helper does not apply.

*Brevo* (`@relkit/brevo`, `brevo()`, adapter id `brevo`, `BREVO_API_KEY`)

- Call: `POST https://api.brevo.com/v3/smtp/email`, header `api-key`, JSON.
- Fields: `sender` and `replyTo` as one `{ email, name }` each, `to`, `cc` and `bcc` as lists of them,
  `subject`, `htmlContent`, `textContent`, `headers`, `attachment` with `content` in Base64 and `name`.
  `tags` takes strings, so each pair is sent as `key:value`. The attachment limits are not confirmed on a
  page that could be read.
- Returns 201 with `messageId`, and 202 for a scheduled send, whose body is not documented.
- `scheduledAt`: `scheduledAt`, ISO 8601 in UTC, at most 72 hours ahead.
- `cancel`: `DELETE /v3/smtp/email/{messageId}`, with the id's angle brackets.
- `get`: two lookups. `GET /v3/smtp/emailStatus/{id}` for a scheduled email, and for a sent one
  `GET /v3/smtp/emails?messageId=…` then `GET /v3/smtp/emails/{uuid}`, whose event names are free text.
- `sendBatch`: `messageVersions` on the same call, up to 1000 versions, 2000 recipients per call and 99 per
  version. A version carries no attachments and no time of its own, and `tags` and `headers` are not per
  version.
- Idempotency: `idempotencyKey`, a UUID, inside the body's `headers`, kept 30 minutes; documented in words
  for batches, and shown for a single send only in an example.

### D25: A PDF's fonts are files of the project

Takumi renders without a browser, so it reads no font of the machine. A template that names a font the
render does not have comes out with other or missing text, and a PDF that looks right on a laptop can differ
in the `relkit docker` image. Revision 4 said nothing about fonts or images.

Two rules hold whatever the spike finds:

- A render uses only fonts it is given as files: a default that comes with RelKit's PDF support, and the
  application's own, kept under `src/templates/pdfs/fonts/`, beside the pdfcn blocks in
  `src/templates/pdfs/blocks/` (D6).
- `relkit build` and the `relkit docker` image carry those files, so one input gives the same pages in
  development, in a build and in the image.

The owner decided the rest on 12 December 2026, after task 1.12: RelKit defines fonts and images, and a
developer never meets a Takumi or React Email API. RelKit ships Inter (SIL Open Font License 1.1, regular and
bold) with `relkit/pdfs` and always passes it, so Takumi's built-in Geist is never used. RelKit registers
every file under `src/templates/pdfs/fonts/`, and a template names a family with CSS. A family no file
provides and a character no font draws are coded errors; Takumi reports nothing for the first and fails on
the second. An `<img>` takes a path RelKit reads from `src/templates/pdfs/` or a `data:` URL; a remote
address is a coded error, where Takumi would drop it silently.

## Risks

- **Nothing was run.** Every runtime claim is the library's own. Phase 1 renders one email and one PDF on Bun
  1.3.10, Node 22 and Node 24 before any other phase starts, and its result can change this design.
- **Takumi is pre-1.0** and released four minor versions in six weeks. It supports a CSS subset (no blur or
  drop shadow). The exact pin limits surprise, and the descriptor and template split limits a later engine
  change to the `templates/pdfs/` folders.
- **WASM in the server bundle.** Takumi is Rust compiled to WASM. Bundled, it does not load on either
  runtime (task 1.2), so `relkit build` keeps it external and installs it in the build (D17).
- **The `tw` prop under strict settings.** Whether Takumi's `tw` prop type-checks under `"jsx": "react-jsx"`
  is unverified (phase 1).
- **A circular type.** A descriptor's `template` is typed by the registry, the registry maps each id to the
  type of its descriptor, and a template reads its props from the registry by id. Whether this causes a
  circular type error is unverified (phase 1).
- **A string is not a reference.** Rename and find-references do not follow a template name or the id in
  `TemplateProps`. The editor plugin reduces this; it does not remove it.
- **Template names are application-wide.** Two services that each name a descriptor `invoice` get one
  template. The props check catches inputs that differ, and `RELKIT_TEMPLATE_SHARED_BY_NAME` warns when
  neither descriptor asked to share (D6). A developer who ignores the warning still gets one design for two
  services.
- **The web type-check of a fullstack project may read the templates.** `web/tsconfig.json` extends the root
  file. Task 1.13 finds out, before any phase that edits `tsconfig.json` (D16).
- **An unsupported operation is visible in the editor.** It is typed as a message so the error can say why
  (D21), and the completion list shows it. If `tsc` cannot print the message readably, the plain error
  stays.
- **Copied pdfcn files drift.** They are the developer's to edit, and upstream fixes do not arrive on their
  own. Whether they can import primitives from `relkit/pdfs` instead of the engine package is unverified.
- **Email dark mode.** Most clients ignore `prefers-color-scheme`. The Inspector labels its dark preview as an
  emulation.
- **The contract is wider than one provider.** Five operations and six capabilities are more to keep stable
  than one `send`. It stays Labs with the rest of emails, and the conformance suite is what holds an adapter
  to it.
- **The same code can type-check against one adapter and not another.** That is the point of typing by
  capability, and it means moving from a provider that schedules to one that does not is a code change, seen
  at type-check time.
- **With no entry, development has every operation.** The local outbox declares everything and nothing is a
  type error; the errors appear when the entry is added. With an entry the types and the outbox follow it
  (D4). The production check already fails without one.
- **Email is the one feature `relkit dev` does not run as configured.** It uses an S3 or a Redis entry and
  not an email entry, unless `--send-emails` is passed. The start line says so (D4).
- **Typing by capability is not proven.** The client's type is computed from the configuration through the
  generated registry. Task 1.11 proves the chain by hand before phase 2. If it needs a change to a Core
  provider type, the proposal's statement that no Core API changes is corrected first.
- **Fonts.** Which default font ships and how font files reach the build is open until task 1.12 (D25).
- **Another open change edits the same requirement.** `add-payload-content-service` also modifies "Complete
  add command surface" of `cli-scaffolding`. The change archived second copies the requirement again from
  the archived specification, or one list overwrites the other (task 9.8).
- **Provider facts were read, not run.** The capability table and the sheets of D24 come from the providers'
  API references. Task 1.10 confirms each before an adapter is written, and a sheet says when it was read.
- **Amazon SES needs a signed request and an account out of the sandbox.** The signer is the adapter's own
  code; a wrong signature fails every send, so it is tested against a known vector.
- **Prepared is not built.** Four providers are named in the documentation of this change and none of them
  works until someone builds it. The CLI and the published packages do not pretend otherwise (D23).
- **One author's benchmark.** The 26 ms against 236 ms figure was not reproduced and is not a reason this
  design depends on.

## Rules the specifications add

The research states behaviour by example. A requirement needs a rule for the cases an example leaves out. The
rules below are not in the research; each follows an existing RelKit rule, named beside it. The owner can
strike any of them before approval.

| Rule in the specifications | Follows |
| --- | --- |
| Outside development, `relkit check` fails for an application with an email and no email entry | `application-configuration`: "A feature without its store fails the check" |
| Development prints one line that emails go to the local outbox and names `--send-emails`; it is not a warning | `application-configuration`: the one line printed when a job service takes jobs |
| `relkit dev` sends to the local outbox whatever the entry, and `--send-emails` uses the entry | An email sent by accident reaches a person, and a flag covers one run (D4) |
| The local outbox is the one local stand-in, stated as an exception | `application-configuration`: "No local provider SHALL stand in for a missing store" |
| `relkit dev` without `--send-emails` does not need an email entry's variables | The entry is not used there (D4) |
| With an entry, the local outbox holds to the capabilities of that entry's adapter | Development then shows the errors production would (D4) |
| RelKit reads `EMAIL_FROM`, and no adapter does | The local outbox has no adapter (D11) |
| On the local outbox a send with no sender is stored with a placeholder and a mark | A scaffolded email names no sender, and nothing is delivered there (D11) |
| A provider call has a timeout of 30 seconds; the declared errors carry `reason` and `retryable`; RelKit does not retry | A retry belongs to the job or task that sends (D11) |
| A send with no sender in the call, the descriptor, the adapter or `EMAIL_FROM` fails with a coded error | The `from` fallback order of D8 has to end somewhere |
| The send span carries the email id, the entry and the outcome, and no recipient, subject or body | `observability`: secret-safe runtime records |
| A PDF render records a span | `managed-resources`: "Logical managed operation spans" |
| A missing engine, or a `takumi-pdf` version other than the pin, fails check, build and start with a coded diagnostic | The dependency check that reports `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED` for adapters today |
| `definePdf` refuses `connection` | A PDF has no provider (D13) |
| `size` accepts at least `"a4"` and `"letter"` | The sample of D13 and the Inspector's page-size presets (D18); the full list waits for phase 1 |
| `render` of a PDF returns `contentType: "application/pdf"` | The bucket `put` sample of D14 |
| A batch item that carries what the adapter's batch does not take, or a list over its `max`, is refused before any request | The research records Resend's batch limits (D3); a silent split or a dropped attachment would hide them |
| The client's optional operations live on the email's own client (`context.emails.<name>.cancel(id)`) | The email selects the entry, and `dependencies` declares emails, not entries |
| An operation the selected adapter does not declare is a type error, and `RELKIT_EMAIL_OPERATION_UNSUPPORTED` at run time | `public-authoring`: "Feature connections are typed by the application's entries" |
| `id` is an opaque string the adapter chooses | Providers cancel and look up by different keys (D21) |
| `get` returns one of nine statuses and the provider's own word | Each provider names delivery states differently (D21, D24) |
| `get`, `update` and `cancel` fail with `emailOperationFailed` | The owner's `emailSendFailed` names a send (D11) |
| `idempotencyKey` is accepted only where the adapter declares `idempotency` | `scheduledAt` works this way (D21); a key dropped in silence lets a retry send twice. The research: the key reaches the provider "where the provider supports one" |
| With no email entry, the client has every operation | D4: the local outbox serves, and it declares every capability |
| The contract is exported from `relkit/emails/provider`, which loads no engine | D3 and D17: an adapter depends only on `relkit` and its runtime loads no React |
| The email adapter contract is Labs | D19; `provider-authoring-kit` makes the provider contract Core, and emails are not Core yet |
| An adapter that is not built is not published and is not a `--provider` value | An empty package or a listed value that fails would mislead (D23) |
| A third-party adapter is added to `providers` by hand | The integration metadata does not name a factory for the CLI to write (D23) |
| `@relkit/ses` reads `SES_REGION`, `SES_ACCESS_KEY_ID` and `SES_SECRET_ACCESS_KEY` under any key; there is no `<KEY>_SES_*` | An entry of `providers` reads the plain name whatever its key (`app-entry-normalization.ts`); the `<KEY>_` prefix of `@relkit/s3` is for `storage` entries (D2) |
| Every variable an email adapter reads has an option that takes an environment binding | Two `providers` entries of one adapter that read the same variables are refused with "Pass the names of one as options" (`app-entry-checks.ts`), so the option has to exist (D2, D3) |
| The type error for an operation or option the adapter lacks names the entry, the adapter and the capability | `NamedEntriesRequired` shows a sentence in a type error the same way (D21) |
| `@relkit/ses` carries its own Signature Version 4 signer; none is added to `relkit` | D3: an adapter depends only on `relkit`, and `@relkit/s3` keeps its signer in its own runtime |
| `ses()` takes an optional session token and does not read the AWS credential chain | `@relkit/s3` takes `sessionToken` the same way |
| A prepared adapter's sheet is removed when the adapter ships | Its facts then live in the adapter's tests and page; two copies would drift |
| `src/templates` is a root of its own: a file under it imports `src/platform` and other files under `src/templates`, and nothing from a service or a route, as a value or as a type | D10, and the rule that Platform cannot import services; the props come from the registry by id (D9) |
| A template types its props with `TemplateProps<"<id>">`, and an id no descriptor has is a type error | `public-authoring`: "Feature connections are typed by the application's entries" types a string from the registry the same way |
| Only a file directly in `src/templates/emails/` or `src/templates/pdfs/` is a template; a file in a subfolder gets no name | The shared pieces live in subfolders (D6) |
| Shared pieces, pdfcn blocks and fonts live under `src/templates/`, in `emails/components/`, `pdfs/blocks/` and `pdfs/fonts/` | One root for everything the server renders, and no JSX in Platform (D5, D6) |
| Two descriptors with the same file name in different services share one template | D6: one folder, one name |
| `relkit check` warns with `RELKIT_TEMPLATE_SHARED_BY_NAME` when two or more descriptors reach one template and none sets `template` | `relkit add` stops on a taken name; a descriptor written by hand had no message (D6) |
| `tags` is a record of string to string that each adapter maps | The owner chose `tags`; the providers shape them differently (D11) |
| An adapter whose provider has no tags or metadata field drops `tags`, and its page says so | Tags are for the provider's analytics and change nothing about delivery; useSend has no field (D24) |
| `relkit add email` stops when the template name is taken, unless the developer shares it or renames | D6: a template name is unique in the application |
| `--provider` on `relkit add email` adds nothing when an email entry exists | `cli-scaffolding`: "Add covers backends and exporters" reuses an entry that exists |
| `relkit add pdf-block` lists its files first and does not overwrite without confirmation | `cli-scaffolding`: "Scaffold mutations are transactional" |
| Scaffolded descriptors hold one example | D8: without examples `relkit check` warns |
| A project with no email and no PDF keeps a `tsconfig.json` without `jsx` | D16 and D17: the edits and the installs happen on the first add |
| `tsconfig.json` lists `template-checks.ts` under `files`, and the first add installs `@types/react` | The two generated files are listed that way today (D16) |
| `relkit check` reports `RELKIT_TEMPLATE_TSCONFIG` for an email or a PDF in a project that lacks a setting | A project can add templates by hand (D16) |
| `tsconfig.json` includes `src/templates/**/*.tsx`, and `RELKIT_TEMPLATE_TSCONFIG` asks whether the templates are included, not for that pattern | A `.tsx` file elsewhere under `src` is not the backend's to type-check, and a literal pattern would become a contract (D16) |
| The first add keeps the `react` the project has, and stops when the engine does not accept that version | The fullstack template has `react` for its web client (D17) |
| A flat-layout service named `templates` stops `relkit add email` and `relkit add pdf`, and fails the check beside an email or a PDF | The name is not reserved for applications that use neither (D5) |
| `relkit/pdfs` exports `TemplateFor` | A project with PDFs only installs no `react-email` (D14) |
| `pdf.render` takes an optional `size` that only the Inspector passes | `render(input)` takes no size (D18) |
| `email.send` needs the confirmation in its input | Every action arrives through the bridge, so "unless the bridge is enabled" refuses nothing (D18) |
| A test sent through an entry is also stored in the outbox, marked with the entry | The Outbox tab lists what the machine holds (D18) |
| A PDF render uses only fonts given as files, and a build carries them | Takumi has no browser and reads no font of the machine (D25) |
| pdfcn blocks are fetched at the revision the CLI records beside the Takumi pin | D12: the engine is pinned exactly |
| Each Inspector action validates its input and appears in the action history | `development-inspector`: "Event and job actions" |

## Decisions by the owner (2026-12-10)

Before the change was written:

- **PDF engine: Takumi.** `takumi-pdf` with `@pdfcn/takumi`, pinned exactly. react-pdf and Forme are not
  chosen (D12).
- **Descriptors are plain `.ts`; the JSX lives in `.tsx` templates** (D5).
- **The template is found by name; `template` is an optional string** (D5, D10).

Answers to the eight open questions of the first draft of this change, and to the one the third answer raised:

| Question | Answer | Where |
| --- | --- | --- |
| Rules the research states for emails only (the missing-template code, the warning without `examples`) | PDFs mirror both: `RELKIT_PDF_TEMPLATE_MISSING`, and the same warning. | D10, `pdf-rendering`, `compiler-graph` |
| How an application gets its `providers.email` entry from the CLI | A flag: `relkit add email <name> --provider resend\|usesend\|postmark`. | D15, `cli-scaffolding` |
| Where `templates/` sits in a flat-layout application | `src/templates/emails` and `src/templates/pdfs`, and the same for every layout. Template names are application-wide; revision 2's per-service rule is replaced. | D5, D6, D10 |
| A public conformance suite for email adapters | Yes, in this change. | D20, `email-delivery` |
| The remaining `send` options | `cc`, `bcc`, `from`, `replyTo`, `headers` and `tags`, beside the four of the research. | D11, `email-delivery` |
| The name of the declared send error | RelKit exports it: `emailSendFailed`, from `relkit/emails`. | D11, `email-delivery` |
| Background sending, and SMTP and Amazon SES adapters | None is planned for now. They stay out of this change and no follow-up change is named. | Non-goals |
| The action behind "Save to bucket" | The button is dropped. The PDF page offers Download only. | D18, `development-inspector` |
| Where shared layout pieces live now that templates are application-wide | They stay in `src/platform/templates/`, as the research has it: `email-layout.tsx`, and pdfcn blocks under `src/platform/templates/pdf/`. `src/templates/` holds only templates found by name. Replaced on 12 December 2026: the shared pieces move under `src/templates/` (see the decisions of that day). | D6, D15, `public-authoring` |

## Decisions by the owner (2026-12-11)

After the change was written, the owner asked how many providers are supported and how another provider is
built and contributed. These are the answers.

| Question | Answer | Where |
| --- | --- | --- |
| The shape providers build on | One base contract that exposes the core methods; each provider lines its API up with them and can extend. It is an interface with one required operation and four optional ones, as RelKit's cache providers already work. | D21 |
| The optional operations | `sendBatch`, `get`, `update` and `cancel`, each behind a capability, with `scheduledAt` on `send` and a typed `provider` field for a provider's own options. | D21, D22, `email-delivery` |
| The providers | Eight were named: Resend, useSend, Postmark, Amazon SES, SendGrid, Mailgun, Brevo and Loops. | D23 |
| Which are built now | Resend, useSend and Amazon SES. | D23, D24 |
| The others | Prepared, with a guide, so any contributor can build one at any time. | D23, D24, `provider-authoring-kit` |
| Loops, once the research showed it cannot take a rendered email | Dropped. Seven providers remain: three built and four prepared. | D23 |

Two answers of 10 December change with these: Amazon SES was "not planned for now" and is now built, and the
`--provider` values were `resend|usesend|postmark` and are now `resend|usesend|ses`.

## Decisions by the owner (2026-12-11, after the review)

A second reader reviewed revision 4 against the repository and raised twelve points. The owner asked which
of them hold and took the answers below.

| Point of the review | Answer | Where |
| --- | --- | --- |
| The local outbox rests on a fact that is wrong at 1.0 | Taken. The outbox is stated as an exception, and the rule it departs from names it. | D4, `application-configuration` |
| Adding an entry turns on real sending in development | Taken. `relkit dev` always sends to the outbox, and real sending from it is asked for. | D4 |
| Phases 2 and 3 use descriptors that phases 4 and 6 build | Taken. The descriptors move to phase 2 and the conformance suite comes before the adapters. | `tasks.md` |
| The spike skips the typing by capability | Taken as a spike task. Not taken: that the Core provider protocol needs a new field. The adapter's `behavior` value already carries literal data. | D21, task 1.11 |
| `tsconfig.json` needs a third edit, and two packages are missing | Taken for the edit and `@types/react`. `react-dom` is not confirmed and goes to the spike. | D16, D17 |
| `relkit/pdfs` has no `TemplateFor` | Taken. | D14 |
| `src/templates` collides with the flat layout | Taken in part. A service named `templates` is an error beside an email or a PDF, and the name is not reserved. Not taken: that the layout migration breaks the templates' imports. It rewrites the imports of every source file, and a test now covers the templates. | D5 |
| The Inspector delta contradicts itself | Taken. The Letter preset is a preview override, the Outbox tab follows D4, the bridge rule says what it refuses, and the read API has a requirement. | D18 |
| PDFs have no font or image story | Taken, as two rules and a spike task. | D25 |
| pdfcn blocks are fetched at the latest revision | Taken. | D15 |
| Four gaps in email behaviour | Taken: `idempotencyKey` follows its capability, a failure with no answer has a rule, RelKit reads `EMAIL_FROM`, and `ses()` takes a session token. Not taken: the AWS credential chain. | D11, D21, D24 |
| Three smaller gaps | Taken: the `cli-scaffolding` requirement shared with another open change, and "a minor release" in the Labs scenario. Not taken: a row in the CI scope table. A path with no row runs every job, so nothing is skipped. | `tasks.md`, `provider-authoring-kit` |

Three details under these answers are not the owner's words, and the owner can strike or rename any of them
before approval: that real sending from development is the flag `relkit dev --send-emails`; that the
timeout of a provider call is 30 seconds; and that the local outbox stores a send with no sender instead of
failing it.

## Decisions by the owner (2026-12-12, after the second review)

A second review read revision 5 for where the files live, for the define APIs and for the provider setup,
and for what must not move when web pages and mobile screens are added. It raised eight points. The owner
asked for them as a list and took all eight.

| Point of the review | Answer | Where |
| --- | --- | --- |
| The `tsconfig.json` edit takes every `.tsx` file under `src` | Taken. The pattern is `src/templates/**/*.tsx`. | D16, `cli-scaffolding`, `typescript-compatibility` |
| `RELKIT_TEMPLATE_TSCONFIG` checks for a literal pattern | Taken. It asks whether the templates are included. | D16, `compiler-graph` |
| Shared pieces are in `src/platform/templates/` | Taken. They move to `src/templates/emails/components/`, `src/templates/pdfs/blocks/` and `src/templates/pdfs/fonts/`. This replaces the answer of 10 December, "They stay in `src/platform/templates/`". | D5, D6, D15, D25, `public-authoring`, `pdf-rendering` |
| Nothing says whether a file in a subfolder is a template | Taken. Only a file directly in the folder is one. | D6, D10, `compiler-graph` |
| The fullstack project is outside the spike, and it has `react` already | Taken as a spike task and a rule for the first add. | D16, D17, task 1.13 |
| A template imports its descriptor's file as a type | Taken. Props are typed by id from the registry, and a template imports nothing from a service. | D9, D10, D14, `email-delivery`, `pdf-rendering` |
| Two descriptors share a template with no message | Taken. `relkit check` warns. | D6, `compiler-graph` |
| A second entry of one adapter cannot be written, and a missing operation's error does not say why | Taken, both. Every variable has an option, the `<KEY>_SES_*` row is corrected, and the error carries a sentence. | D2, D3, D21, D24, `email-delivery` |

Six details under these answers are not the owner's words, and the owner can strike or rename any of them
before approval: the folder names `components`, `blocks` and `fonts`; the registry interfaces `Relkit.Emails`
and `Relkit.Pdfs`; that `TemplateFor` takes an id as `TemplateProps` does; that a template may not import a
service even as a type; the code `RELKIT_TEMPLATE_SHARED_BY_NAME`; and the option names `apiKey`,
`serverToken` and `domain`.

## Decisions by the owner (2026-12-12, after the spike)

Phase 1 found results that differ from this design; `evidence/report.md` records each.

| Result of the spike | Answer | Where |
| --- | --- | --- |
| `relkit build` cannot bundle `takumi-pdf`: the Bun build fails to write its WASM, and the Node build's server exits at start with `ENOENT` (task 1.2) | Keep `takumi-pdf` external and install it at the pin in the build's `package.json`. Not chosen: loading the WASM through `takumi-pdf/no-init` from a file the build copies. | D17, Risks, `pdf-rendering`, task 6.9 |
| Fonts and images (task 1.12): Takumi has a built-in Geist font, fails on an uncovered character, reports nothing for an unknown family, and drops file and remote images silently | RelKit defines fonts and images, and a developer never meets a Takumi or React Email API. RelKit ships Inter (OFL 1.1, regular and bold) and always passes it; Takumi's built-in font is never used. Font files under `src/templates/pdfs/fonts/` are registered by RelKit and named with CSS. An unknown family and an uncovered character are coded errors. `<img>` takes a project file or a `data:` URL; a remote address is a coded error. | D25, `pdf-rendering`, task 6.8 |
| The email client cannot read an adapter's capabilities from `typeof app`: `ApplicationDescriptor` keeps its entries only as names (task 1.11) | Add one optional, type-only member that carries the entries as authored. It has no value at run time. | D21, proposal, task 2.4 |
| The shadcn CLI writes pdfcn blocks into `src/components`, `src/lib` and `src/types` (task 1.5) | `relkit add pdf-block` fetches the registry items itself and writes every file under `src/templates/pdfs/blocks/`, rewriting the imports; it does not run the shadcn CLI. | D15, task 7.4 |
| pdfcn builds its blocks on `takumi-pdf` 0.11.0; RelKit pins a newer version (task 1.5) | Keep RelKit's pin. A test renders every block `relkit add pdf-block` offers, at the recorded pdfcn commit, and runs in each release that moves the pin or the commit. | D15, task 7.4 |
| Versions to pin (task 1.7) | `takumi-pdf` exactly `0.22.2`, `react-email` `^6.11.20`, and `react-dom` beside `react`. RelKit releases move the Takumi pin; applications never deal with it. | D12, D17, `package-distribution`, `email-delivery` |
| The image render of task 1.2 cannot run before that fix | Moved to task 6.9; 1.2 closes with the `relkit dev` and build results. | `tasks.md` |

## Open questions

None. The owner answered the questions of the first draft on 10 December 2026, the one the provider
research raised, about Loops, on 11 December, the points of the first review the same day, and the points
of the second review on 12 December; see the four "Decisions by the owner" sections.

## Unverified points

Phase 1 closed them on 12 December 2026. `evidence/report.md` records each result and
`evidence/provider-research.md` the provider and library facts. What no page settles is listed there under
"Points the spike could not close"; the adapters and sheets mark each as not confirmed.

## Sources

- RelKit at `837a27d`: `packages/relkit/src/app/define-app.types.ts`, `app-provider.types.ts`,
  `app-provider-capabilities.ts`, `packages/relkit/src/services/define-service.types.ts`,
  `packages/cli/src/compiler/context-registry.ts`,
  `packages/cli/src/compiler/discovery/source-id-helpers.ts`, `packages/cli/src/editor.ts`,
  `templates/default/v1/api/tsconfig.json`, `integrations/packages/s3`, `examples/commerce`,
  `apps/inspector/app`, `packages/relkit/src/inspector-api/actions.types.ts`,
  `apps/docs/content/docs/maturity.mdx`
- [React Email 6.0](https://resend.com/blog/react-email-6.md),
  [render utility](https://react.email/docs/utilities/render),
  [React Email 5.0](https://resend.com/blog/react-email-5),
  [React Email profile, November 2026](https://nuntly.com/email-frameworks/react-email)
- [pdfcn](https://www.pdfcn.dev/), [pdfcn docs](https://www.pdfcn.dev/docs),
  [pdfcn review and benchmark](https://botmonster.com/web-dev/pdfcn-pdf-components-for-react/)
- [Takumi](https://github.com/kane50613/takumi), [takumi-pdf docs](https://takumi.kane.tw/docs/pdf),
  [takumi-pdf 0.18.2](https://github.com/kane50613/takumi/releases/tag/takumi-pdf%400.18.2)
- [Forme](https://github.com/danmolitor/forme), [@formepdf/react](https://www.npmjs.com/package/@formepdf/react)
- [react-pdf changelog](https://react-pdf.org/changelog), [compatibility](https://react-pdf.org/compatibility),
  [releases](https://github.com/diegomura/react-pdf/releases)
- [Resend idempotency keys](https://resend.com/docs/dashboard/emails/idempotency-keys),
  [Resend batch](https://resend.com/docs/api-reference/emails/send-batch-emails),
  [useSend send email](https://docs.usesend.com/api-reference/emails/send-email.md),
  [Postmark email API](https://www.postmarkapp.com/developer/api/email-api),
  [Postmark sending guide](https://postmarkapp.com/developer/user-guide/send-email-with-api)
- Read on 11 December 2026 for D24:
  [Resend send](https://resend.com/docs/api-reference/emails/send-email),
  [Resend schedule](https://resend.com/docs/dashboard/emails/schedule-email),
  [Resend update](https://resend.com/docs/api-reference/emails/update-email),
  [Resend cancel](https://resend.com/docs/api-reference/emails/cancel-email),
  [Resend retrieve](https://resend.com/docs/api-reference/emails/retrieve-email),
  [Resend rate limit](https://resend.com/docs/api-reference/rate-limit),
  [useSend OpenAPI](https://docs.usesend.com/api-reference/openapi.json),
  [useSend batch](https://docs.usesend.com/api-reference/emails/batch-email.md),
  [useSend get](https://docs.usesend.com/api-reference/emails/get-email.md),
  [useSend update schedule](https://docs.usesend.com/api-reference/emails/update-schedule.md),
  [useSend cancel schedule](https://docs.usesend.com/api-reference/emails/cancel-schedule.md),
  [Amazon SES SendEmail](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html),
  [SES Message](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_Message.html),
  [SES Attachment](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_Attachment.html),
  [SES SendBulkEmail](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendBulkEmail.html),
  [SES GetMessageInsights](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_GetMessageInsights.html),
  [SES quotas](https://docs.aws.amazon.com/ses/latest/dg/quotas.html),
  [Postmark messages API](https://postmarkapp.com/developer/api/messages-api),
  [Postmark size limits](https://postmarkapp.com/support/article/1056-what-are-the-attachment-and-email-size-limits),
  [SendGrid mail send](https://www.twilio.com/docs/sendgrid/api-reference/mail-send/mail-send),
  [SendGrid stopping a scheduled send](https://www.twilio.com/docs/sendgrid/for-developers/sending-email/stopping-a-scheduled-send),
  [SendGrid X-Message-ID](https://www.twilio.com/docs/sendgrid/glossary/x-message-id),
  [Mailgun messages](https://documentation.mailgun.com/docs/mailgun/api-reference/send/mailgun/messages/post-v3--domain-name--messages),
  [Mailgun schedule delivery](https://documentation.mailgun.com/docs/mailgun/user-manual/sending-messages/schedule-delivery),
  [Brevo send](https://developers.brevo.com/reference/send-transac-email.md),
  [Brevo batch](https://developers.brevo.com/docs/batch-send-transactional-emails.md),
  [Brevo delete scheduled](https://developers.brevo.com/reference/delete-scheduled-email-by-id.md),
  [Loops transactional](https://loops.so/docs/api-reference/send-transactional-email)
