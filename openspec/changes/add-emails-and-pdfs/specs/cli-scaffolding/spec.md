## MODIFIED Requirements

### Requirement: Complete add command surface

The CLI SHALL expose add commands for service, function, error, event, event-function, job, cache, bucket, tool, prompt, agent, constants, route, middleware, transform, database, auth, email, pdf, and pdf-block. Each command SHALL accept its documented headless flags, prompt for unresolved choices interactively, normalize friendly names with a preview, and generate compile-ready source following current authoring conventions.

#### Scenario: Friendly artifact name is entered

- **WHEN** a user enters `Send Receipt` for a function
- **THEN** the preview and plan identify `send-receipt.function.ts`, `sendReceipt`, and its domain-qualified stable identity before any write

#### Scenario: Internal service member is requested

- **WHEN** `add function` or `add event` receives `--internal`
- **THEN** the descriptor is created in the selected domain but omitted from `defineService`

#### Scenario: Route path is added

- **WHEN** `add route /users/:id/details` succeeds
- **THEN** it creates `src/routes/users/[id]/details/route.ts`, and required and optional catch-all parameters use `[...name]` and `[[...name]]`

#### Scenario: Friendly email name is entered

- **WHEN** a user enters `Order Receipt` for an email in the `orders` service
- **THEN** the preview and plan identify `emails/order-receipt.email.ts`, `src/templates/emails/order-receipt.tsx`, `orderReceipt`, and its domain-qualified stable identity before any write

## ADDED Requirements

### Requirement: Email and PDF scaffolds are a descriptor and a template

`relkit add email <name>` SHALL create the descriptor `emails/<name>.email.ts` in the selected service and
the template `src/templates/emails/<name>.tsx`. `relkit add pdf <name>` SHALL create `pdfs/<name>.pdf.ts`
and `src/templates/pdfs/<name>.tsx`. Neither command SHALL edit `service.ts`. In the flat layout the
descriptor folder SHALL be created beside that service's `service.ts`; the template path is the same.

#### Scenario: An email is added

- **WHEN** `relkit add email order-receipt --service orders` succeeds
- **THEN** both files exist and `service.ts` is unchanged

#### Scenario: A PDF is added

- **WHEN** `relkit add pdf invoice --service orders` succeeds
- **THEN** `src/services/orders/pdfs/invoice.pdf.ts` and `src/templates/pdfs/invoice.tsx` exist and
  `service.ts` is unchanged

#### Scenario: A flat-layout application

- **WHEN** `relkit add email welcome --service accounts` runs in an application with
  `src/accounts/service.ts`
- **THEN** it creates `src/accounts/emails/welcome.email.ts` and `src/templates/emails/welcome.tsx`

#### Scenario: The template name is taken

- **WHEN** `relkit add email invoice --service billing` runs and `src/templates/emails/invoice.tsx` exists
- **THEN** the preview says the name is taken, and the command writes nothing unless the developer chooses to
  share that template or picks another name

### Requirement: Scaffolded emails and PDFs are ready to preview

A scaffolded descriptor SHALL hold an input schema and one example, and a scaffolded template SHALL type its
props with `TemplateProps<"<id>">` for the descriptor's id and SHALL import no file of a service. The
command SHALL regenerate the context registry, so the id resolves before its check runs. The result SHALL
pass `relkit check` with no warning, or every change of the command SHALL be rolled back.

#### Scenario: The scaffold passes the check

- **WHEN** `relkit add email order-receipt --service orders` succeeds
- **THEN** `relkit check` passes with no warning about examples, and the Inspector can preview the email

#### Scenario: The scaffolded template

- **WHEN** `relkit add email order-receipt --service orders` succeeds
- **THEN** `src/templates/emails/order-receipt.tsx` declares its props with `TemplateProps` and the id the
  scaffolded descriptor has, imports nothing from `src/services`, and `bun run typecheck` passes

#### Scenario: The scaffold fails its check

- **WHEN** the check after either command fails
- **THEN** every file and every edit of the command is rolled back

### Requirement: The first email or PDF prepares the project

The first `relkit add email` SHALL install `react` and `react-email`, and the first `relkit add pdf` SHALL
install `react` and `takumi-pdf` at the pin, each with `@types/react` as a development dependency. Both
SHALL make three edits to `tsconfig.json`: `"jsx": "react-jsx"`, `src/templates/**/*.tsx` in `include`, and
`.relkit/generated/template-checks.ts` in `files`. The edits SHALL be in the command's transaction, keep
the file's other content and comments, and be skipped when present.

#### Scenario: The first email in a fresh project

- **WHEN** `relkit add email welcome` runs in a project created from the `api` template
- **THEN** `react` and `react-email` are dependencies, `@types/react` is a development dependency,
  `tsconfig.json` has `"jsx": "react-jsx"`, includes `src/templates/**/*.tsx` and lists `template-checks.ts`
  under `files`, and `bun run typecheck` passes

#### Scenario: The props check runs after the scaffold

- **WHEN** a developer then adds a required prop to `src/templates/emails/welcome.tsx` that the input lacks
- **THEN** `bun run typecheck` fails in `template-checks.ts` and names the template

#### Scenario: A second email

- **WHEN** `relkit add email order-receipt` runs after the first
- **THEN** `package.json` and `tsconfig.json` are unchanged

#### Scenario: A PDF after an email

- **WHEN** `relkit add pdf invoice` runs in a project that already has an email
- **THEN** only `takumi-pdf` is installed and `tsconfig.json` is unchanged

#### Scenario: The install fails

- **WHEN** the package manager fails while installing the engine
- **THEN** no file of the command remains and `tsconfig.json` is as it was

### Requirement: The first add changes only what templates need

Neither `relkit add email` nor `relkit add pdf` SHALL add a `tsconfig.json` pattern that covers a `.tsx`
file outside `src/templates`. A package the project already has SHALL keep its version: the command SHALL
install only what is missing, and SHALL stop before any write, naming both versions, when the project's
`react` is outside the range the engine accepts.

#### Scenario: The first email in a fullstack project

- **WHEN** `relkit add email welcome` runs in a project created from the `fullstack` template
- **THEN** `react` and `@types/react` keep the versions the project had, only `react-email` is installed,
  and `bun run typecheck` passes for the root and for `web`

#### Scenario: A `react` the engine does not accept

- **WHEN** the project's `react` is outside the range `react-email` accepts
- **THEN** the command writes nothing, installs nothing and names the installed version and the accepted
  range

#### Scenario: A client file under `src`

- **WHEN** the first `relkit add email` runs in a project that has a `.tsx` file under `src` and outside
  `src/templates`
- **THEN** `tsconfig.json` gains no pattern that includes that file

### Requirement: The first email declares `EMAIL_FROM`

The first `relkit add email` SHALL add `EMAIL_FROM` to the environment example with an example sender, with
or without `--provider`, and SHALL NOT add it twice.

#### Scenario: The first email

- **WHEN** `relkit add email welcome` runs in a project with no email
- **THEN** the environment example has `EMAIL_FROM` with an example sender

### Requirement: A service named `templates` stops the scaffold

`relkit add email` and `relkit add pdf` SHALL stop before any write with `RELKIT_TEMPLATES_FOLDER_TAKEN`
when `src/templates/service.ts` exists. The message SHALL say to rename the service or to move to the
grouped layout with `relkit migrate layout`.

#### Scenario: A flat-layout application with a `templates` service

- **WHEN** `relkit add email welcome` runs in an application that has `src/templates/service.ts`
- **THEN** it writes nothing, installs nothing and names both ways out

### Requirement: Add email can add the provider entry

`relkit add email <name>` SHALL accept `--provider` with `resend`, `usesend` or `ses`. With the flag and
no entry that serves email, it SHALL add the entry to `providers`, install the adapter's package and add the
adapter's variables to the environment example, as transactional edits. It SHALL reuse an email entry that
exists. Without the flag it SHALL add no entry, and the application SHALL stay on the local outbox.

#### Scenario: The first email with a provider

- **WHEN** `relkit add email welcome --provider resend` runs in an application with no email entry
- **THEN** `providers` gains `email: resend()`, `@relkit/resend` is a dependency, the environment example
  names `RESEND_API_KEY` and `EMAIL_FROM`, and `relkit check` passes, or every change is rolled back

#### Scenario: An entry exists

- **WHEN** `relkit add email order-receipt --provider ses` runs in an application that has
  `providers: { email: resend() }`
- **THEN** the configuration is unchanged, and the result says that the existing entry `email` is used

#### Scenario: No flag

- **WHEN** `relkit add email welcome` runs in an application with no email entry
- **THEN** no entry and no adapter package is added, and the result says emails go to the local outbox

#### Scenario: An unknown provider

- **WHEN** `--provider` names a value outside the three
- **THEN** the command fails before any write and lists the three values

### Requirement: Email providers of the CLI come from one table

The values of `--provider` on `relkit add email` SHALL come from one table in the CLI with one row per
shipped email adapter: the value, the package, the factory and the variables it writes to the environment
example. Adding a shipped adapter SHALL need one row and no other change to the command. An adapter outside
the table SHALL be added to `providers` by hand, as the email adapter guide shows.

#### Scenario: An adapter ships later

- **WHEN** `@relkit/postmark` ships and its row is added to the table
- **THEN** `relkit add email welcome --provider postmark` adds `email: postmark()`, the package and
  `POSTMARK_SERVER_TOKEN`, and the help, the prompt and the error list show four values

#### Scenario: A third-party adapter

- **WHEN** a developer installs `relkit-acme-mail` and adds `email: acmeMail()` to `providers` by hand
- **THEN** `relkit check` passes and `relkit add email welcome` reuses that entry

### Requirement: PDF blocks come from the pdfcn registry

`relkit add pdf-block <name>` SHALL run the shadcn registry for `@pdfcn/takumi/<name>` and SHALL place the
files under `src/templates/pdfs/blocks/`. It SHALL list the files it will write before writing, SHALL NOT
overwrite an existing file without confirmation, and SHALL say in its result that the files are the
developer's to edit and that upstream fixes do not arrive on their own.

#### Scenario: A block is added

- **WHEN** `relkit add pdf-block invoice-minimal` succeeds
- **THEN** the files of `@pdfcn/takumi/invoice-minimal` exist under `src/templates/pdfs/blocks/`, none of
  them is a registered template name, and `bun run typecheck` passes

#### Scenario: The block exists

- **WHEN** the command runs again, a target file exists and the developer does not confirm
- **THEN** it writes nothing and names the file

#### Scenario: The registry cannot be reached

- **WHEN** the registry request fails
- **THEN** the command fails with a coded error that names the block and the registry, and writes nothing

### Requirement: PDF blocks are fetched at a recorded revision

The CLI SHALL record, beside the `takumi-pdf` pin, the revision of the pdfcn registry its blocks come from.
`relkit add pdf-block` SHALL fetch that revision and never the latest, and the pin and the revision SHALL
change in the same release.

#### Scenario: The registry moves on

- **WHEN** the registry publishes a newer `invoice-minimal` and the installed CLI is unchanged
- **THEN** `relkit add pdf-block invoice-minimal` writes the files of the recorded revision, and they compile
  against the pinned `takumi-pdf`
