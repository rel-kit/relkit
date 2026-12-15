# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added is
> first seen to fail without the change. Keep implementation files at or under 250 lines.
>
> **Gate.** Phase 0 is a go or no-go gate: no package work starts until 0.7 records "go" for every item or a
> changed design the owner has seen.
>
> **Labs.** Every new export carries `@experimental`, and every new docs page carries the Labs badge.
>
> **Effect rules.** Every task that edits code follows the
> [use-effect skill](../../../.agents/skills/use-effect/SKILL.md): read its required references before the
> phase they govern, and check each Effect API used against the pinned version's source. Before a task's box
> is ticked, every TypeScript file it changed passes the traits check (`check_traits` of the traits server,
> against `.agents/traits`) in its final state. Each phase that edits code ends with a task for the
> `effect-reviewer` agent, which runs on Opus or Sonnet and is never the session that wrote the code.
>
> **Text.** Help text, CLI output lines, error catalog entries and docs pages are written with the
> `docs-writer` agent.
>
> **Machine.** One building or testing job at a time, at most four workers, every heavy command with a
> timeout. Each task runs only the narrow check it names; the full gate runs once, in phase 10.
>
> **Order.** Phases run 0 to 10. Work is on the branch `add-exported-services`, cut from `main` after
> `fast-start-and-build` is merged, in the main checkout without a worktree. One pull request for the whole
> change; nothing merges before every task is verified on it. Merging and npm are the owner's.
>
> **Findings.** A result that differs from what the design assumes is recorded under "Decided", told to the
> owner in the phase report, and does not stop the phase unless it is a gate item of phase 0.

## 0. Spike gate

- [ ] 0.1 In a scratch script inside `packages/relkit/tests`, make a second object from a function, an event, an error, a cache, a bucket, a task, a job, a channel, an email and an agent descriptor (same options and handler, new unbound identity), bind the original and the copy under two names in one process with the existing identity functions (`invocation/identity-bind.ts`), and invoke both. Verify each kind runs under both names with no "already bound" error; list every hidden property (symbol-keyed or non-enumerable) a copy has to carry.
- [ ] 0.2 In the same script, build a handler context for the copy through a name map (`moyasar.idempotency` → `payments.idempotency`) and call `context.cache.moyasar.idempotency`, `context.fail("moyasar.declined")` and a nested function by its package name. Verify the cache key, the raised error code and the callee's span carry the folder's name.
- [ ] 0.3 Register one `defineEntity` twice in one database service under two prefixes (entity name, table, accessor), with a relation between two entities of the same prefix, on Postgres and on SQLite. Verify `relkit db migrate create` writes both sets of tables with correct foreign keys and that a second run writes no change.
- [ ] 0.4 Write the option type of design D10 as a type-only prototype against a hand-written contract type and three fake application registries (no cache, one cache, three caches; a MongoDB-only database). Verify under TypeScript 5.9 and the TypeScript 7 compiler that each case gives the error text the design shows, and record both compilers' exact messages.
- [ ] 0.5 Prototype the environment pass of design D5 on a copy of a commerce service: collect `context.env.X`, `relkit.env.X` and destructured reads, and flag computed reads and `env` passed whole. Verify it finds every read the service makes, and record its time on `examples/commerce`.
- [ ] 0.6 Check MongoDB on the pinned MikroORM version: create a collection and a declared index for an entity registered under a prefixed name from a migration file. Verify against a local MongoDB that the collection and index exist with the prefixed names.
- [ ] 0.7 Record the result of 0.1 to 0.6 in `design.md` under "Spike result": go or no-go per item, each difference from the design, and the decision it changes. Remove the scratch files. On a no-go that has no changed design, stop and report to the owner.

## 1. Authoring

- [ ] 1.1 Add `exportService` and `exportService.hook` to `packages/relkit/src/services` with their types (`props`, `hooks`, `dev`, `database.drivers`, `routes.basePath`, metadata), exported from `relkit/services` with `@experimental`. Verify with unit tests in `packages/relkit/tests` (frozen result, invalid options rejected) and type tests in `tests/types` for the `props` and hook types.
- [ ] 1.2 Add the dependency kind `hooks` to the dependency maps and name lists (`functions/function-context.types.ts`, `functions/dependency-names.types.ts`) and to routes' declared clients, and `context.hooks.<service>.<name>` to the handler context. Verify with type tests: a listed hook is typed from its schemas, an unlisted one is not on the context.
- [ ] 1.3 Add `context.props` for functions, tasks, jobs, event functions and routes of a service that has an `export.ts`, typed from the schema with defaults applied; no `props` elsewhere. Verify with type tests and a runtime test that defaults are applied.
- [ ] 1.4 Let the engine run a service in its own project with the `dev` props and hook implementations of design D6, and report `RELKIT_SERVICE_EXPORT_DEV_VALUE` when a missing one is used. Verify with an integration test of a package fixture under `relkit dev --prepare` and one invocation.
- [ ] 1.5 Teach discovery about the new factories (`compiler/discovery/ast-prefilter-scan.ts`, `source-facts-factory.ts`) and validate `export.ts`: one per service, a named export under the service's name, the service it wraps is the folder's own. Verify with compiler fixtures in `tests/compiler` for each failure and the passing case.
- [ ] 1.6 Infer the requirements of design D4 from the exported service's graph (caches, buckets, entities and `databases`, channels, jobs and tasks, durable event functions, emails, agents) and the supported drivers from entity features; report `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED`. Verify with a fixture per kind whose expected requirement list is compared exactly.
- [ ] 1.7 Add the environment pass of design D5 with `RELKIT_SERVICE_EXPORT_ENV_DYNAMIC`, `RELKIT_SERVICE_EXPORT_PROCESS_ENV` and `RELKIT_SERVICE_EXPORT_ENV_UNDEFINED`, taking each variable's kind from the package's `defineEnv`. Verify with fixtures for a named read, a destructured read, a computed read, `env` passed whole, `process.env` and an undeclared variable.
- [ ] 1.8 Allow `routes/**/route.ts` inside a service that has an `export.ts` (`compiler/route-file.ts`, `normalize-route-file.ts`), with paths under `routes.basePath`, and keep the existing diagnostic for other services. Verify with fixtures and an HTTP test that the package's own server answers the route.
- [ ] 1.9 Add the check rules of the `exported-services` spec as modules under `compiler/check-probes`, listed in `probe-plan.ts`: `…_HOOK_UNDECLARED`, `…_HOOK_UNUSED` (warning), `…_CROSS_SERVICE`, `…_OUTSIDE_IMPORT`, `…_CONNECTION`, `…_RAW_SQL`, `…_DEV_VALUE` (warning). Verify with one failing and one passing fixture per rule.
- [ ] 1.10 Add every code of this phase to `packages/relkit/src/diagnostics/codes` with title, what happened and fix, written with the `docs-writer` agent. Verify the diagnostics catalog test and `bun run test:docs`.
- [ ] 1.11 Write the first half of the guide "Export a service" in `apps/docs` (layout, `exportService`, props, hooks, development values, the rules) with the `docs-writer` agent, and add the Labs row to `scripts/maturity-features.ts`. Verify `bun run test:docs` and `bun scripts/maturity.ts`.
- [ ] 1.12 Add changesets for `relkit` and `@relkit/cli`. Verify the changelog check of `bun run check`.
- [ ] 1.13 The `effect-reviewer` agent passed the diff of this phase against the `use-effect` skill and the traits; its findings are fixed and it has read the new diff.

## 2. Library build

- [ ] 2.1 Make `relkit build` choose a library build when the project has an exported service (`commands/build.ts`), say which it built, and reject `--accept-contract` on a server build. Verify with CLI tests of both project kinds.
- [ ] 2.2 Compile `src` to `dist/` with declarations using the project's compiler, leaving out `relkit.config.ts`, the development database service and tests. Verify on a package fixture that `dist/index.js` imports in a clean Node and Bun process and exposes each export.
- [ ] 2.3 Write `dist/relkit.contract.json` (design D3) with a schema, a `formatVersion`, sorted keys and no value of any variable or `dev` value. Verify with a snapshot test, a test that two builds write the same bytes, and a test that a fixture's secret values appear nowhere in `dist/`.
- [ ] 2.4 Rewrite the emitted declaration of each `export.ts` so the export's type is `ExportedService<Contract>`, and add `RequirementsOf`. Verify with a type test that imports the built fixture and reads its requirements, props and hooks from the type.
- [ ] 2.5 Fail the build with `RELKIT_SERVICE_EXPORT_PEER` when `relkit` is not a peer dependency, and print the summary of the plan's section 5.7. Verify with CLI tests and a snapshot of the output.
- [ ] 2.6 Add `--export` to `create-relkit` (`packages/create-relkit/src/options.ts`, a package template under `templates/default/v1`) and to `relkit add service` (`cli-help-add.ts`, `cli-command-add.ts`, scaffolding). Verify `bun run test:generator`: a created package passes `relkit check` and `relkit build` as written, and a second exported service is re-exported from the entry module.
- [ ] 2.7 Document the build, the contract and the two commands in "Export a service" with the `docs-writer` agent, regenerate the CLI reference and add the codes of this phase to the catalog. Verify `bun apps/docs/scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [ ] 2.8 Add changesets for `@relkit/cli` and `create-relkit`. Verify the changelog check of `bun run check`.
- [ ] 2.9 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 3. Import

- [ ] 3.1 Add `importService` to `packages/relkit/src/services` (design D8): it returns a service descriptor holding an instance of every member of the export, carrying what 0.1 listed. Verify with unit tests that two imports of one export share no member object and that the export's own objects stay unbound.
- [ ] 3.2 Add the option types of design D10 (`ImportOptions`, the message types, TSDoc from the contract) and the two registry additions (database drivers, imports) in `compiler/context-registry.ts`. Verify with type tests on TypeScript 5.9 and 7 for zero, one and several entries, an unsupported driver, a missing required prop and a missing required hook, asserting the message text recorded in 0.4.
- [ ] 3.3 Discover `importService` in `service.ts`, read the import's members and contract from the evaluated descriptor, and add them to the graph as nodes named `<folder>.<word>` that record package, version, export and package name (`compiler/normalize-name-form.ts` and the graph node types). Verify with a compiler fixture whose graph is compared, and that a package installed but not imported adds nothing.
- [ ] 3.4 Bind each instance in the generated manifest through the application's `service.ts` (`generate-manifest-identities.ts`). Verify with an integration test that an imported function is invoked by its folder name and nested calls resolve.
- [ ] 3.5 Build the context of every member of an import through the name map of design D9: own members, errors raised with `context.fail`, hooks, and `database`. Verify with integration tests of the three `imported-services` naming scenarios (application call, package error, package cache).
- [ ] 3.6 Apply the import's entry for each kind before the existing selection rule (design D11) in the provider resolution (`provider/profile-normalization.ts` and its callers), and report `RELKIT_SERVICE_IMPORT_REQUIREMENT` and `RELKIT_CONNECTION_REQUIRED` in the check and at startup. Verify with fixtures for a named entry, `default`, one entry, none and several without a choice, and a started-build test.
- [ ] 3.7 Validate `props` against the contract's schema in the check and at startup (`RELKIT_SERVICE_IMPORT_PROPS_INVALID`) and supply them as `context.props`. Verify with fixtures for a missing and a malformed value and an integration test that reads a default.
- [ ] 3.8 Lower each hook implementation to a `hook` graph node with its dependency edges, run it as a nested invocation with the application's clients, validate its input and output, fall back to the export's default, and report `RELKIT_SERVICE_IMPORT_HOOK_MISSING`. Verify with the five hook scenarios of the `imported-services` spec, including the span's name and parent.
- [ ] 3.9 Add the import's variables to the application's environment contract with their kinds, limit `context.env` inside the import to them, and support renames with `envVar.secret` and the other builders. Verify with startup tests (missing secret names the import), a rename test and a test that an application variable reads as `undefined` inside the import.
- [ ] 3.10 Report `RELKIT_SERVICE_IMPORT_CONFLICT` for a member name and an environment variable shared by two owners, in the check and at startup, with both sources and the fix. Verify with a fixture per conflict.
- [ ] 3.11 Add the `access` option of design D19, typed by the application's roles and permissions, enforced by the engine for every caller. Verify with access tests over HTTP, a tool call and the runtime handle, and a type test for an unknown role.
- [ ] 3.12 Report `RELKIT_SERVICE_IMPORT_CONTRACT_VERSION` and `RELKIT_SERVICE_IMPORT_RUNTIME_COPY`. Verify with a fixture whose contract has an unknown format version and one whose package installs its own `relkit`.
- [ ] 3.13 Add the name, version and contract hash of every imported package to the whole-result cache key (`packages/cli/src/cache/check-identity.ts`). Verify with a test that upgrades a fixture package without touching the application and sees the check evaluate again.
- [ ] 3.14 Measure the development-loop benchmark's reload numbers for a 100-function app with and without one import of a ten-member export. Verify the published budgets still pass; record both numbers under "Decided".
- [ ] 3.15 Write the guide "Import a service" in `apps/docs` (the file, typed options, props, hooks, variables, access, conflicts) with the `docs-writer` agent and add the codes of this phase to the catalog. Verify `bun run test:docs`.
- [ ] 3.16 Add changesets for `relkit` and `@relkit/cli`. Verify the changelog check of `bun run check`.
- [ ] 3.17 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 4. Routes

- [ ] 4.1 Serve an import's route files under its `basePath`, else the export's, as ordinary routes with IDs from the final path, in OpenAPI and under the application's path-scoped middleware. Verify with HTTP tests of the three scenarios of the first `http-runtime` requirement and an OpenAPI snapshot.
- [ ] 4.2 Report a method and path shared with an application route or another import as `RELKIT_SERVICE_IMPORT_CONFLICT`. Verify with a fixture.
- [ ] 4.3 Add `mount: false` and the import's `handler`, allow `ALL` for a service handler in a catch-all route file (`normalize-route-file.ts`), relax the no-`handler` rule for imported services only (`services/descriptor-guards.ts`), and warn when routes are neither mounted nor handled. Verify with HTTP tests of both scenarios and a test that a plain service with `handler` is still rejected.
- [ ] 4.4 Document routes, `basePath` and `mount: false` in both guides with the `docs-writer` agent. Verify `bun run test:docs`.
- [ ] 4.5 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 5. Database

- [ ] 5.1 Record an exported service's entities in the contract (name, table, registered key, fields, indexes, relations) from the files under its `entities/` folder, and fail the package's check when one relates to an entity outside the service. Verify with fixtures and a contract snapshot.
- [ ] 5.2 Register an instance of each imported entity in the bound database service with the folder prefix on entity name, table and accessor (design D13), with no entry in the `entities` map, and list it in the generated types. Verify on Postgres and SQLite with the first two scenarios of the `database-module` delta and a table-name conflict fixture.
- [ ] 5.3 Give the application read-only repositories for imported entities and deny writes at run time with `RELKIT_SERVICE_IMPORT_WRITE_DENIED`. Verify with a type test and an integration test that an untyped write fails and writes nothing.
- [ ] 5.4 Limit `context.database` inside an import to its own entities under the package's keys, and give hooks the application's view. Verify with the three scenarios of the third `database-module` requirement.
- [ ] 5.5 Include imported entities in `relkit db migrate create` and name the import and its installed version in `RELKIT_DB_MIGRATION_PENDING` (`database/migration-runner.ts`). Verify with a test that upgrades a fixture package with a new column: the check reports it and the next migration adds the column only.
- [ ] 5.6 Write collections and declared indexes for imported entities on MongoDB from a snapshot in the migrations folder, leaving the application's own MongoDB migrations blank. Verify against a local MongoDB with the two new scenarios of the `document-databases` delta.
- [ ] 5.7 Add adoption of unprefixed tables to the migration (design D15) for `--adopt-tables` and for a renamed import folder. Verify on Postgres and SQLite that rows survive the rename and that without the flag the unprefixed table is left alone and mentioned.
- [ ] 5.8 Document the data rules in both guides and on the migrations page with the `docs-writer` agent: prefixes, read-only access, write denial and its limit for raw SQL, upgrades, MongoDB, and that a renamed column is a drop and an add. Add the codes of this phase to the catalog. Verify `bun run test:docs`.
- [ ] 5.9 Add changesets for `relkit` and `@relkit/cli`. Verify the changelog check of `bun run check`.
- [ ] 5.10 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 6. Siblings and several imports

- [ ] 6.1 Allow a dependency of an exported service on a public member of another exported service of the same package, record the sibling in the contract, and reject a read of a sibling's entity. Verify with a two-service package fixture.
- [ ] 6.2 Add the `services` option to `importService`, typed from the registry's imports, map the sibling's package name to the bound folder inside the import, and report `RELKIT_SERVICE_IMPORT_SIBLING_MISSING`. Verify with the three sibling scenarios of the `imported-services` spec, as type tests and as a check fixture.
- [ ] 6.3 Verify two imports of one export end to end: an integration test with `payments` and `payments-eu` on one database service, different props and hooks, separate tables, cache keys and job identities, and a conflict on a shared variable until one is renamed.
- [ ] 6.4 Document several services per package and several imports of one export in both guides with the `docs-writer` agent. Verify `bun run test:docs`.
- [ ] 6.5 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 7. CLI, testing and Inspector

- [ ] 7.1 Add `relkit add service <name> --from <package>` with `--exported`, the headless flags of design D23 and the scaffold transaction: write `service.ts`, bind or ask for each requirement, ask for required props, write typed hook stubs, update `.env.example`, run the migration creation, print the result lines. Verify `bun run test:generator` with the five scenarios of the `cli-scaffolding` requirement, and that the written file type-checks.
- [ ] 7.2 Add `--all` and the offer to import a missing sibling. Verify with a two-export package fixture.
- [ ] 7.3 Add `--update`: stubs for new required props and hooks, bindings checked again, developer lines kept. Verify with a fixture upgraded from one contract to the next and a run that changes nothing.
- [ ] 7.4 Add `relkit remove service <name>` and `--drop-tables` beside the existing `remove auth` (`cli-command-auth.ts`, `command-dispatch-tools.ts`). Verify with tests for an import, an ordinary service and the drop migration, which is written and not applied.
- [ ] 7.5 Add `props` to `invokeFunction` and `props` and `hooks` to `createTestApplication` in `packages/testing`, with hook replacements through `clients`. Verify with tests in `packages/testing` for a package fixture and an application fixture.
- [ ] 7.6 Send the import's package, version, export, bindings, variables' names, hooks and props on the service node (`graph/service-nodes.types.ts`) and show them in the Inspector's service page (`apps/inspector/app/domains`), with the "Imported" badge and read-only imported entities. Verify `bun run test:inspector` with the four scenarios of the `development-inspector` delta.
- [ ] 7.7 Document the commands in both guides, the testing options on the testing page and the Inspector view, with the `docs-writer` agent; regenerate the CLI reference. Verify `bun apps/docs/scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [ ] 7.8 Add changesets for `@relkit/cli`, `@relkit/testing` and `@relkit/inspector`. Verify the changelog check of `bun run check`.
- [ ] 7.9 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 8. Breaking-change report

- [ ] 8.1 Compare the built contract with the committed baseline `relkit.contract.json` and classify each difference by the table of the plan's section 9 (design D22). Verify with a unit test per row of the table.
- [ ] 8.2 Print `RELKIT_SERVICE_EXPORT_BREAKING` with the list and the version the changes require, without failing the build, and add `relkit build --accept-contract`. Verify with CLI tests for a removed function, an added function, no baseline and an accepted baseline.
- [ ] 8.3 Document versioning for package authors in "Export a service" with the `docs-writer` agent, add the code to the catalog and regenerate the CLI reference. Verify `bun apps/docs/scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [ ] 8.4 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 9. Proof

- [ ] 9.1 Create `examples/relkit-moyasar` with `create-relkit --export`: the service of the plan's section 5 (functions `createPayment`, `refund`, `getPayment`; events `paid`, `failed`; error `declined`; the idempotency cache; a receipts bucket; the `Payment` and `WebhookEvent` entities; the webhook route), with tests against a local fake of the Moyasar API and no real key. Verify its `check`, `test` and `build` scripts pass and its contract matches the plan's summary.
- [ ] 9.2 Import it into `examples/commerce` as `payments` with `relkit add service payments --from relkit-moyasar`, fill in `getCustomer`, call `payments.createPayment` from the order flow and mark an order paid from `payments.paid`. Keep the sample's data and applied migrations. Verify `bun run test:examples` and that the one new migration creates only the two prefixed tables.
- [ ] 9.3 Import the packed `relkit-moyasar` into the owner's logistics application, outside the repository, and run a payment through the webhook against the local fake. Verify the request trace in the Inspector and record the application, the package version and the result under "Decided".
- [ ] 9.4 List every place that names Better Auth in `packages/cli`, `packages/relkit` and `packages/better-auth`, and sort each into "moves to the import path" or "stays auth-specific" (design D24). Record the table under "Decided". Verify the list against a search for `better-auth` and `defineBetterAuthService` in those packages.
- [ ] 9.5 Move the first group onto the import path: the mounted handler and `mount: false`, the `ALL` route form, the database service edge, the one-instance check, conflicts and production dependencies. `defineBetterAuthService` keeps its options and behaviour. Verify the existing Better Auth suites pass with no test changed, and that a search finds the special cases of the first group gone.
- [ ] 9.6 Add changesets for `@relkit/better-auth` and the packages 9.5 touched. Verify the changelog check of `bun run check`.
- [ ] 9.7 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 10. Gate

- [ ] 10.1 Check that every code this change adds has a catalog entry and an error page, every new export has `@experimental`, and the maturity table, the two guides and the CLI reference agree. Verify `bun scripts/maturity.ts`, `bun run konsistent -- validate` and `bun run test:docs`.
- [ ] 10.2 Commit, then run `bun scripts/ci-local.ts --full` on that commit. Verify it passes; fix and repeat the failed jobs by name until it does.
- [ ] 10.3 Push the branch and open the pull request with the summary of each phase and the entries under "Decided". Verify GitHub CI is green on the pull request.

## Workflow follow-up

- Publishing `relkit-moyasar` to npm is the owner's, after the pull request is merged.
- Archive the change after the merge and verify the archived specs.

## Decided
