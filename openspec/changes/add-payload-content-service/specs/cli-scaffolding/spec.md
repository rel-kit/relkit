# cli-scaffolding Delta

## ADDED Requirements

### Requirement: Content scaffolding is complete

`relkit add content` SHALL add, as one transactional edit, a content definition with a first collection and
an upload collection, the content service, and every generated content file with its migration. It SHALL
reuse a Postgres `database` entry or build one in the same plan, SHALL add a `storage` entry when none
exists, and SHALL NOT apply a migration or generate a secret.

#### Scenario: Content is added to an API project

- **WHEN** a developer runs `relkit add content` in a project with a Postgres `database` entry
- **THEN** the definition, the service, two collections, the entities, one migration, the function files and
  the route files are written, `relkit check` passes, and the next step it names is `relkit db migrate up`

#### Scenario: The secret is declared and left blank

- **WHEN** `relkit add content` succeeds
- **THEN** the environment contract declares `PAYLOAD_SECRET` as a secret and `.env.example` holds the name
  with no value

#### Scenario: Content is added without a database

- **WHEN** `relkit add content` runs in a project without a database service
- **THEN** the same transaction creates a Postgres database service, and the content entities are its
  entities

#### Scenario: The database is not Postgres

- **WHEN** `relkit add content` runs in a project whose only `database` entry is `sqlite()`
- **THEN** it fails before any write and names `postgres()`

#### Scenario: The edit fails midway

- **WHEN** a write fails after some files of `relkit add content` were written
- **THEN** every file is restored to its state before the command

### Requirement: Content scaffolding writes the admin host

In a project with a Next.js web app, `relkit add content` SHALL also write the admin host files and move the
existing app into its own route group, in the same transaction.

#### Scenario: A project with a web app

- **WHEN** `relkit add content` runs in a project created from the `fullstack` template
- **THEN** the admin host files are written under `web/`, the existing pages are moved into `web/app/(app)`,
  and `next build web` succeeds

### Requirement: Content generation command

`relkit content generate` SHALL regenerate the content entities, the generated function and route files and
one migration after a hand edit of the collections, SHALL NOT apply the migration, and SHALL NOT change a
file it did not generate.

#### Scenario: A collection was edited

- **WHEN** a developer adds a field to a collection and runs `relkit content generate`
- **THEN** the entity file and one migration change, and the output names `relkit db migrate up`

#### Scenario: Nothing changed

- **WHEN** `relkit content generate` runs twice without an edit between
- **THEN** the second run writes no file and no migration

## MODIFIED Requirements

### Requirement: Complete add command surface

The CLI SHALL expose add commands for service, function, error, event, event-function, job, cache, bucket, tool, prompt, agent, constants, route, middleware, transform, database, auth, email, pdf, pdf-block, and content. Each command SHALL accept its documented headless flags, prompt for unresolved choices interactively, normalize friendly names with a preview, and generate compile-ready source following current authoring conventions.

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
