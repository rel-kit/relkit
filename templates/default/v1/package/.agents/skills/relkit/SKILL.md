---
name: relkit
description: Build and change an application made with RelKit, a TypeScript backend framework. Use in a project that has relkit.config.ts when adding services, functions, routes, jobs, agents, a database, auth, emails, PDFs or notifications, when importing or exporting a service package, when calling the app from React, when upgrading its RelKit version, or when preparing its container image for a host. Reads the version-matched docs before writing RelKit code. Not for changing the RelKit framework itself.
---

# Work in a RelKit application

Run commands from the application root, where `relkit.config.ts` and `package.json` live. Use
`bun run relkit <command>` for the project's installed CLI, and check `bun run relkit <command>
--help` before relying on an option, especially after an upgrade. Use the package manager the
lockfile shows; do not infer it from a runner.

## Read the docs before you write RelKit code

RelKit's APIs change between releases, and what you remember may be wrong.
Read in this order and stop at the first source that answers the question:

1. `node_modules/relkit/docs`, the docs of the installed version. Start at
   `node_modules/relkit/docs/llms.txt`, an index of pages by topic.
2. [https://relkit.dev/llms.txt](https://relkit.dev/llms.txt), the same index for the latest
   release, when the installed package has no `docs` folder.
3. The TypeScript declarations in `node_modules/relkit` and the output of `relkit <command> --help`
   for an exact signature or option.

The `references/` folder of this skill holds short quick references. Where one differs from the
docs of the installed version, the docs win.

| Area                                  | Quick reference                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| CLI commands and options              | [CLI](references/cli.md)                                                       |
| Config, environments, stores          | [Configuration](references/config-environments.md)                             |
| Service design, functions, errors     | [Domain APIs](references/domain-apis.md)                                       |
| Events and subscribers                | [Events](references/events-apis.md)                                            |
| Routes and request policy             | [HTTP](references/http-apis.md), [streaming](references/streaming-apis.md)     |
| Tasks and jobs                        | [Jobs](references/jobs-apis.md)                                                |
| Agents, tools, prompts                | [Agents](references/agent-apis.md)                                             |
| Emails (Labs)                         | [Emails](references/emails-apis.md)                                            |
| PDFs (Labs)                           | [PDFs](references/pdfs-apis.md)                                                |
| Inbox and push (Labs)                 | [Notifications](references/notifications-apis.md)                              |
| Service packages (Labs)               | [Import](references/service-import.md), [export](references/service-export.md) |
| Typed client and every React hook     | [Client](references/client-apis.md)                                            |
| Database, auth, cache, storage        | [Data](references/data-apis.md), [realtime](references/realtime-apis.md)       |
| Tracing and the Inspector             | [Observability](references/observability-apis.md)                              |
| Tests                                 | [Testing](references/testing-apis.md)                                          |
| Docker image and host                 | [Deployment](references/deployment.md)                                         |
| Moving a flat app to grouped services | [Layout migration](references/layout-migration.md)                             |

## Start every task

Infer the kind of request; do not ask the user to classify it.

- **Feature:** establish the problem, scope, expected behavior and acceptance criteria. State a
  short implementation and verification plan, then proceed. The plan is not a second approval.
- **Bug:** establish expected and actual behavior, reproduce it, and trace the failing path. Keep a
  confirmed cause apart from a hypothesis, state the fix before editing, and say so when you cannot
  reproduce it.
- **Discussion:** explain options, tradeoffs and a recommendation, and change no files. In a mixed
  request, keep the discussion part read-only.
- **New app:** ask together, before writing files, which database engine (or none) and whether
  sign-in is needed. Sign-in needs a database. Then run
  `bunx create-relkit@latest <name> --template minimal|api|agent|fullstack|tasks`. For a
  package that exports a service, pass `--export` in place of `--template`; the two together
  fail. Add `--package-manager npm|pnpm` for a Node project, whose tests run on Vitest, and
  `--no-agents` to leave out `AGENTS.md`. The creator warns
  about combinations the tests have not covered; `--strict` refuses them. Do not invent options.
- Reuse choices the user or the project already made. Do not restart onboarding for an unrelated fix.
- Build backend work unless asked for more: add no pages, `app.js`, `assets.css` or demo
  interfaces. Keep existing frontend files and the Inspector.
- Suggest an optional module only when it solves part of this task, say what it adds, and ask before
  adding one that was not requested.

## Answer the design questions

Pick the questions by the kind of request and answer each in one line. Record the answers in the
plan you state before editing, and again in the pull request description or the commit message
when the work ends in one, so a reviewer reads the design and not only the diff. Read the docs
page of an API you have not used in this project before you answer for it. An answer you cannot
give is a question for the user, not a guess.

| Request    | Answer                                                                       |
| ---------- | ---------------------------------------------------------------------------- |
| New app    | The new app questions, then all ten for its first capability                 |
| Feature    | All ten                                                                      |
| Bug or fix | The fix questions, then 7, 8 and 10; all ten when the fix changes a contract |
| Discussion | None; say which answers each option would change                             |

New app:

- **Purpose:** what does the application do, and who calls it: a browser, another server, a model?
- **Services:** which domains does it start with, one line each? See
  [service design](references/domain-apis.md).
- **Data:** which database engine, or none? What must survive a restart?
- **Sign-in:** who signs in, and how?
- **Starter:** which template, and why not a smaller one?

Bug or fix:

- **Cause:** what is the confirmed cause, and what shows it? A guess is recorded as a guess.
- **Scope:** what is the smallest change that fixes it? Does it change an input, an output, an
  error, a route, an event payload or a durable version? Then it changes a contract.
- **Regression:** which test fails before the fix and passes after it?

Feature, and anything that changes a contract:

1. **Owner:** which service owns this rule and its state? Why not an existing one?
2. **Kind:** which descriptor is it, and why not the others? A function for a call that answers
   now, a task for work that can wait or must be retried, a job to give a task its public name,
   schedule and client access, an event for a fact others react to, a route to map HTTP to a
   public function or to mount a raw handler.
3. **Calls:** which names does it list in `dependencies`? Is each one public in its own service?
4. **Exposure:** which members become public in `service.ts`, and which get a route, a tool or a
   channel? Everything else stays private.
5. **Caller:** who may call it? Where is the session checked, and where does the owner ID come
   from? Never from the input.
6. **Data:** which database does it write? Does one transaction cover the change? What leaves
   only after the commit?
7. **Retry:** what happens when it runs twice? A task, an event function and a webhook route must
   give the same result on a second run.
8. **Failure:** which declared errors can it raise, and which status does a caller see?
9. **Maturity:** is each API Core or Labs? See [Core and Labs](https://relkit.dev/docs/maturity),
   and tell the user before building on a Labs one.
10. **Proof:** which test and which real request show it works, and show a denied caller refused?

## Add a capability

1. Read the `src/` tree, `relkit.config.ts` and the tests of the owning area before adding files.
   Keep the installed version and the project's conventions.
2. Name the owning service. A service owns one cohesive business responsibility and its rules;
   separate capabilities with distinct rules, lifecycles or public contracts, and keep entities that
   share rules together. Do not make a service per table, endpoint or noun, and do not make a
   product-named catch-all. Reuse the existing owner for a small feature. For work across several
   capabilities, put a short ownership map in the plan: service, owned rules and state, public
   operations and events, dependencies, and any transaction that spans services.
3. Scaffold with `bun run relkit add <kind>` (list the kinds with `bun run relkit add --help`), then
   edit the generated source. A script or non-interactive run passes the kind, name, service, route
   mode and mappings explicitly. The command never overwrites an existing route file.
4. Place the code:
   - `src/services/<name>/service.ts` selects the service's public functions, events, tasks and
     jobs; keep its functions, schemas, agents, tools, helpers and assets beside it. It does not
     expose HTTP or authorize callers.
   - `src/routes/**/route.ts` maps a URL and method to a public service operation and holds
     transport concerns only. Rules every caller needs belong in the function.
   - `src/platform` holds environment contracts and explicitly imported configuration. It cannot
     import services or routes.
   - Use another descriptor by its name, never by importing it:
     `dependencies: { functions: ["billing.charge"] }`, read at
     `context.functions.billing.charge`; a job's
     `task: "orders.exportOrders"`; a tool's `target: "orders.getOrder"`; an agent's
     `tools: ["orders.lookupOrder"]`. An import from another service or a route goes through that
     service's `service.ts`. Import RelKit APIs from `relkit` and `relkit/*`; `@relkit/app` was
     removed in 1.0. Do not import compiler or runtime internals or edit `.relkit/generated` and
     `.relkit/build`.
   - Name each descriptor `<service>.<word>`: a kebab-case file with its kind suffix, exported by
     name under its camelCase word (`export const createOrder` in `create-order.function.ts`). The
     word never ends with the kind (`orderCreated`, not `orderCreatedEvent`). A service exports
     itself by name and lists members by name:
     `export const orders = defineService({ functions: ["orders.createOrder"] })`. Descriptors may
     leave out `id`; an `id` is one camelCase word, and an error needs one. See
     [Names and IDs](https://relkit.dev/docs/build/services/naming-and-discovery#names-and-ids).
   - A route file exports one map:
     `export const routes = defineRoutes({ GET: "orders.getOrder" })`. A handler raises a
     declared error with `context.fail("orders.notFound", data)` after listing it in
     `errors: ["orders.notFound"]`.
   - `relkit.config.ts` groups `providers` by category (`ai`, `jobs`, `email`, `push`), and a feature
     names its entry with `connection`, such as an agent's `connection: "smart"`. Read variables
     with `envVar` from `relkit/config`. `check: { deprecated: "error" }` fails on an older form.
   - Rename with `bun run relkit rename <kind> <old> <new>`, then `--write`; never rename a
     descriptor file by hand. Without `id`, a task, job, event, event function, cache, bucket,
     channel, notification or error takes its stored ID from its file name, and its runs, entries,
     inbox items or objects stay under the old ID. Pass `--accept-identity-change` only after the
     user agrees to that.
     The editor plugin renames a name only where no file moves and no stored ID changes; it
     refuses the rest with the `relkit rename` command to run.
   - A flat `src/<name>/service.ts` app keeps its layout; `relkit add` follows the layout it
     detects, and an empty project is grouped. Never mix layouts, nest services or add
     `src/services/service.ts`. Keep IDs, exposure, `connection` names and durable versions when
     you move source.
5. Keep one shared database and auth service with one migration history. A function call runs in one
   transaction per database, and a nested call joins it in a savepoint. Events and jobs leave after
   the commit, and a second database never joins the transaction.
6. For a database, run `bun run relkit add database --driver sqlite|postgres`. `mysql()` and
   `mongo()` have no `--driver` value: follow
   [MySQL](https://relkit.dev/docs/integrations/mysql) or
   [MongoDB](https://relkit.dev/docs/integrations/mongodb). After an entity change, run
   `bun run db:generate`, review the migration, then run `bun run db:migrate`. Scaffolding applies
   no SQL. Keep existing entities, migration history and data; never reset a history or split it
   by service.
7. For a store the app names in `relkit.config.ts` on Postgres, Redis or S3, run
   `bun run relkit docker` and `docker compose up -d` before `bun run dev`. It writes
   `compose.yaml` and the values in `.env.local`. A missing variable stops the start with
   `RELKIT_PROVIDER_ENV_MISSING`. Tests need no services: `@relkit/testing` uses fakes and test
   databases.
8. A webhook is a route like any other. In production the server lets through a `POST`, `PUT`,
   `PATCH` or `DELETE` with no `Origin`, `Referer`, `Sec-Fetch-Site` or cookie, as providers send
   it, so the route is public until it checks: verify the provider's signature in a raw handler
   or in middleware. A raw handler reads the `Request` it is given. Middleware reads the body
   through `context.req`, never `context.req.raw`, so the route still gets the bytes. See
   [Receive a webhook](https://relkit.dev/docs/build/routes/raw-handlers#webhooks).
9. Verify the change (see Verify the change).

Read [service design](references/domain-apis.md) for the standard service layout and who owns
what, and
[Services](https://relkit.dev/docs/build/services) and
[Routes](https://relkit.dev/docs/build/routes) for the current APIs.

## Add auth

Auth needs a database service; add one first when the app has none. Read
[Set up Better Auth](https://relkit.dev/docs/build/auth/better-auth) and the guide
[Add email and password sign-in](https://relkit.dev/guides/auth/email-password-sign-in) first.

RelKit runs on one Better Auth version, 1.7.32 since RelKit 1.9. On another one, `relkit check`,
`relkit build` and the server stop with `RELKIT_DEPENDENCY_VERSION_UNSUPPORTED`: install the
version the message names, such as `bun add better-auth@1.7.32`, and do not pin around it. An
application with the phone number plugin that comes from an older Better Auth must also
[clear the unverified numbers](https://relkit.dev/guides/upgrade/better-auth-1-7-32#clear-unverified-numbers)
it saved: until then a victim's sign-in by phone code can open an attacker's account.

1. Run `bun run relkit add auth --adapter better-auth` once. It adds the Better Auth file
   `src/services/auth/better-auth.ts` and its service, and installs the packages. It creates no
   secret, tables or migration. In a new application it prints
   `Verification: skipped. The auth entities are not generated yet.` and keeps its files: go on with
   step 2. If it stops with `RELKIT_ADD_VALIDATION_FAILED` and leaves no
   files, follow the Manual tab of the Set up Better Auth page, then continue.
2. Ask the user to set `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Do not invent or commit secrets.
3. Run `bun run relkit auth generate`, review the migration it creates, then run
   `bun run db:migrate`. Run `auth generate` again after any edit to `better-auth.ts`. Never edit
   `entities/auth.entities.ts`; `RELKIT_AUTH_ENTITIES_STALE` reports a difference.
4. Enable or remove a plugin with `bun run relkit add auth <plugin>` and
   `bun run relkit remove auth <plugin>`. The removal creates a migration that drops tables and
   does not apply it.
5. Protect each route and function. Take the owner from the authenticated session and enforce
   ownership in the domain operation; never accept a submitted owner ID as authority. Check the
   session and ownership inside a protected stream too. See
   [Protect routes](https://relkit.dev/docs/build/auth/protect-routes).
6. Test sign-in and denial with `@relkit/testing/better-auth`, then through real HTTP.

## Add notifications

Labs. An inbox in the application's database, and pushes to devices. Read
[Notifications](https://relkit.dev/docs/build/notifications) first. The application needs sign-in and a
Postgres, MySQL or SQLite database.

1. Run `bun run relkit add notification <name> --service <service>`. The first run also writes
   `src/services/notifications/service.ts`, its routes, and a `redis()` cache entry when there is none.
   No Redis: remove that entry and write `defineNotificationsService({ inbox: { live: false } })`.
   `--provider fcm|onesignal` turns push on and adds the entry; `--service-folder` picks another folder
   when `notifications` is taken. Then run `bun run db:generate`, review the migration, and run
   `bun run db:migrate`.
2. Edit `notifications/<name>.notification.ts`: `input` and a synchronous `content` that returns the text.
3. Send from a handler that lists it under `dependencies.notifications`:
   `context.notifications.orders.orderShipped.send({ to: userId, input, idempotencyKey })`. `to` takes one
   user ID or up to 500. `cancel(id)` takes it back.
4. In React use `useNotifications`, `useNotificationPreferences` and `usePush` from the generated client.
   Mount `usePush` in the root layout, and call `enable()` from a click.
5. Test with `app.notifications`: `deliver()` sends what is due, `sent()` and `inbox(userId)` read it back.
   `createTestPushFake` from `@relkit/testing` plays the provider.
   Take `createTestApplication` from `@relkit/testing/better-auth`.

Never do these:

- Put a secret in the text: it is stored and shown as written.
- Mount a route or a tool for `addToGroup`, `removeFromGroup` or `removeUser`. Write a function that
  checks the caller and calls them.
- Set `identityKey: false` on `onesignal()` to get past an error: any browser can then claim any user.
- Run `relkit dev --send-push` or a broadcast without the user's word: it reaches real devices.

## Add an email or a PDF

Labs. Read [Emails](references/emails-apis.md) or [PDFs](references/pdfs-apis.md) first.

1. Run `bun run relkit add email <name> --service <service>` or
   `bun run relkit add pdf <name> --service <service>`; `--provider resend|usesend|ses` on an
   email also adds the provider entry. A template imports only `src/templates` and `src/platform`.
2. List it under `dependencies.emails` or `dependencies.pdfs`, then call
   `context.emails.<service>.<name>.send({ to, input })` or
   `context.pdfs.<service>.<name>.render(input)`.
3. RelKit does not retry a failed send. After a timeout the email may have gone out: retry only
   with an `idempotencyKey`, or it can send twice.
4. `relkit dev` keeps every email in the local outbox and sends nothing. Pass `--send-emails`
   only on the user's word: it reaches real inboxes.
5. Test with `app.emails.sent()`: a test application sends nothing.

## Import or export a service package

Labs. Read [import](references/service-import.md) or [export](references/service-export.md) first.

- **Import:** install the package, then run `bun run relkit add service <folder> --from <package>`;
  it writes the first migration without applying it. Call members by the folder's name, such as
  `payments.charge`. Its functions are served only by route files that name them, and its
  middleware runs only where you mount it. Read an import's tables; never write them.
- **Before a new version:** `bun run relkit service diff <folder> --to <version>`, then
  `bun run relkit add service <folder> --from <package> --update`.
- **Remove:** `bun run relkit remove service <folder>`. Its tables stay, but the next
  `relkit db migrate create` writes a migration that drops them, and `--drop-tables` writes that
  migration at once. Either way the rows are lost when it is applied: get the user's word first,
  and read every migration before `relkit db migrate up`.
- **Export:** wrap the service in `src/services/<name>/export.ts` with `exportService`, and give
  `dev` values so `relkit dev` runs it alone. `relkit` must be in `peerDependencies`.

## Upgrade RelKit

1. Read the installed version in `package.json` and the target version. All RelKit packages share
   one version, so change `relkit`, `create-relkit` and every `@relkit/*` dependency together.
2. Open [Upgrade guides](https://relkit.dev/guides/upgrade) and work one release at a time,
   starting with the release after the installed one. Where the guide names a `relkit migrate`
   rule, run `bun run relkit migrate` to preview, then add `--write`; apply every other Before and
   After change by hand. Commit first: `--write` refuses to run, with `RELKIT_MIGRATE_DIRTY`,
   when a file it would change has uncommitted changes.
   In 1.x, a minor release can break Core: the changelog marks the change Breaking and links its
   guide section, and `relkit migrate` rewrites the code that has to change. A patch never does.
   A minor release can also deprecate a form: it keeps working, `relkit check` warns with a
   `RELKIT_DEPRECATED_*` or other coded warning, and `relkit migrate` rewrites it, as in 1.3.
   A breaking change can also raise a requirement, with no code to rewrite: 1.8 needs Bun 1.4.1 or
   later (`bun upgrade`, then move `packageManager`, the `Dockerfile` and CI), and 1.9 needs Better
   Auth 1.7.32 (`bun add better-auth@1.7.32`, then clear unverified phone numbers if the
   application uses the phone number plugin: see Add auth). The server refuses to start on an older Bun with
   `RELKIT_BUN_VERSION_UNSUPPORTED`. Node 22 and 24 are unaffected.
   Releases before 1.0 had no deprecation window and no migration rule, except the 0.9 guide, where
   `relkit migrate` rewrites most changes. Read
   [Versioning and upgrades](https://relkit.dev/docs/versioning) for the policy.
3. Reinstall with the project's package manager, then run `bun run check`, `bun run typecheck`,
   `bun run relkit dev --prepare`, `bun run test` and `bun run build`.
4. Treat the move to grouped services as optional. Preview it with `bun run relkit migrate layout`,
   review conflicts, then add `--write`. `--rollback` with the migration record it wrote restores
   only bytes it still owns. Keep that record. After a move or a rollback, run check, typecheck and
   `bun run relkit dev --prepare` before `bun run dev`.
5. Check `bun run relkit <command> --help` for options that changed, and keep migration history and
   data.

## Deploy

Deploy only when the user asks. Creating a service, pushing an image or changing a host's
variables can cost money: get approval for the target, never create, change or delete hosted
resources without it, and keep secrets out of logs, images and committed files.

1. Run `bun run check`, `bun run typecheck`, `bun run test` and `bun run build`.
2. Run `bun run relkit docker` once. It writes the `Dockerfile` and `.dockerignore`, which are the
   user's afterwards. A differing file stops with `RELKIT_DOCKER_FILE_CONFLICT`: show the difference
   before using `--force`. The one lockfile beside `package.json` picks the runtime.
3. Build and run the image locally, then check `/healthz` returns
   `{"status":"ready","live":true,"ready":true}`. A missing store variable keeps it at 503.
4. Apply migrations once before new code takes traffic, from the new image:
   `bun server/migrate.js` on a Bun image, `node server/migrate.js` on a Node image. A `sqlite()`
   database migrates in `server/start.js`.
5. Check the host provides an always-on Linux container, the store variables the config names, a
   health check on `/healthz`, and 70 seconds between SIGTERM and kill: the server drains for 60
   seconds, or for `RELKIT_DRAIN_TIMEOUT_MS` when set; raise the host's wait with it.
   Do not add `@relkit/inspector` to the image.
6. Report the image, the host, the variable names set (not values), the commands run and every step
   skipped or not verified.

The full reference is [Deploy with Docker](https://relkit.dev/docs/operate/deploy-docker); the
`relkit-deploy` skill carries the same checklist for repositories that install it.

## Verify the change

Compare the final services and route targets with the ownership map and the design answers: each
capability has real operations under its owner, imports use public contracts, and no catch-all
hides behind empty services. Passing `relkit check` validates structure, not cohesion.

`relkit check` enforces these, and stops on each at level `"error"`:

- An import that crosses a service or leaves Platform (`RELKIT_DOMAIN_BOUNDARY`).
- A listed name that names nothing or is private (`RELKIT_MISSING_TARGET`,
  `RELKIT_DEPENDENCY_PRIVATE`).
- Functions that list each other in a cycle (`RELKIT_DEPENDENCY_CYCLE`).
- A listed name the handler never reads (`RELKIT_DEPENDENCY_UNUSED`).
- `getRelkit()` in a handler, in place of `dependencies` (`RELKIT_HANDLE_IN_HANDLER`,
  `RELKIT_HANDLE_UNDECLARED`).
- An older API form (`RELKIT_DEPRECATED_*`, `RELKIT_EXPORT_NAME`).
- Names and IDs (`RELKIT_ID_FORMAT`, `RELKIT_NAME_COLLISION`).
- The types of every call: the check runs the type-check too.

No check sees these; you must hold them:

- One cohesive responsibility per service, and no catch-all.
- The right kind: function, task, job, event or route.
- Rules in the function, transport only in the route.
- The owner from the session, never from input.
- The same result when a task, an event function or a webhook runs twice.
- One transaction per database; events and jobs leave after the commit.
- A declared error raised where it applies: no rule reports an error listed by name and never
  raised.
- A Labs API only after telling the user.

Several of these rules only warn, or are off, until the config raises them. A new project
has these levels in `relkit.config.ts`; where they are missing, set them when the user agrees:

```ts
check: {
  deprecated: "error",
  nameCollision: "error",
  dependencyUnused: "error",
  handleInHandler: "error",
  handleOutsideStartup: "error",
},
```

Never lower a level or add an `as never` cast to pass a check; fix the code, or
stop and tell the user. See [check levels](references/config-environments.md).

Review the diff and the CLI's created and updated files, then run the scripts `package.json`
defines, as applicable:

```sh
bun run check
bun run typecheck
bun run test
bun run build
```

- `check`, `build` and `dev` keep the last passing check in `.relkit/cache` and reuse it when no
  input changed; `build` stops with "Build is up to date". The folder holds only reusable results
  and is safe to delete. A result looks stale? Run the command again with `--no-cache` first, then
  `bun run relkit cache clear`. `--timings` shows where a slow command spends its time.
- Exercise a changed endpoint against `bun run dev` and check the real status and body. Test
  success, invalid input and denied access. A direct function test does not cover request mapping.
- Replay the original bug through the boundary that failed.
- To inspect a development run, use `bunx relkit add inspector`, then `bun run inspector` in a
  second terminal (`--port` changes the UI port from 3210). Keep dev and Inspector as separate
  processes, and keep `.relkit/observability`. Production builds exclude rich inspection.
- Stop every server and client you started.

Report what changed, the exact checks and results, and every check that failed, was skipped or was
blocked, with the effect on confidence. Written code or passing unit tests alone are not complete
delivery when affected runtime behavior is untested.
