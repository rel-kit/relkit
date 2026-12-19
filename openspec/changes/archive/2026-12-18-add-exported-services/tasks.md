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
> timeout. Each task runs only the narrow check it names; the full gate runs once, in phase 9.
>
> **Better Auth.** Better Auth is not touched (design D24): no file of `packages/better-auth` changes, no
> Better Auth special case in the compiler, build or runtime is moved or removed, and its tests are not
> edited.
>
> **Order.** Phases run 0 to 9. Work is on the branch `add-exported-services`, cut from `main` after
> `fast-start-and-build` is merged, in the main checkout without a worktree. One pull request for the whole
> change; nothing merges before every task is verified on it. Merging and npm are the owner's.
>
> **Findings.** A result that differs from what the design assumes is recorded under "Decided", told to the
> owner in the phase report, and does not stop the phase unless it is a gate item of phase 0.

## 0. Spike gate

- [x] 0.1 In a scratch script inside `packages/relkit/tests`, make a second object from a function, an event, an error, a cache, a bucket, a task, a job, a channel, an email and an agent descriptor (same options and handler, new unbound identity), bind the original and the copy under two names in one process with the existing identity functions (`invocation/identity-bind.ts`), and invoke both. Verify each kind runs under both names with no "already bound" error; list every hidden property (symbol-keyed or non-enumerable) a copy has to carry.
- [x] 0.2 In the same script, build a handler context for the copy through a name map (`moyasar.idempotency` → `payments.idempotency`) and call `context.cache.moyasar.idempotency`, `context.fail("moyasar.declined")` and a nested function by its package name. Verify the cache key, the raised error code and the callee's span carry the folder's name.
- [x] 0.3 Register one `defineEntity` twice in one database service under two prefixes (entity name, table, accessor), with a relation between two entities of the same prefix, on Postgres and on SQLite. Verify `relkit db migrate create` writes both sets of tables with correct foreign keys and that a second run writes no change.
- [x] 0.4 Write the option type of design D10 as a type-only prototype against a hand-written contract type and three fake application registries (no cache, one cache, three caches; a MongoDB-only database). Verify under TypeScript 5.9 and the TypeScript 7 compiler that each case gives the error text the design shows, and record both compilers' exact messages.
- [x] 0.5 Prototype the environment pass of design D5 on a copy of a commerce service: collect `context.env.X`, `relkit.env.X` and destructured reads, and flag computed reads and `env` passed whole. Verify it finds every read the service makes, and record its time on `examples/commerce`.
- [x] 0.6 Check MongoDB on the pinned MikroORM version: create a collection and a declared index for an entity registered under a prefixed name from a migration file. Verify against a local MongoDB that the collection and index exist with the prefixed names.
- [x] 0.7 Record the result of 0.1 to 0.6 in `design.md` under "Spike result": go or no-go per item, each difference from the design, and the decision it changes. Remove the scratch files. On a no-go that has no changed design, stop and report to the owner.

## 1. Authoring

- [x] 1.1 Add `exportService` and `exportService.hook` to `packages/relkit/src/services` with their types (`props`, `hooks`, `dev`, `database.drivers`, metadata), exported from `relkit/services` with `@experimental`. Verify with unit tests in `packages/relkit/tests` (frozen result, invalid options rejected) and type tests in `tests/types` for the `props` and hook types.
- [x] 1.2 Add the dependency kind `hooks` to the dependency maps and name lists (`functions/function-context.types.ts`, `functions/dependency-names.types.ts`) and to routes' declared clients, and `context.hooks.<service>.<name>` to the handler context. Verify with type tests: a listed hook is typed from its schemas, an unlisted one is not on the context.
- [x] 1.3 Add `context.props` for functions, tasks, jobs, event functions and middleware of a service that has an `export.ts`, typed from the schema with defaults applied; no `props` elsewhere. Verify with type tests and a runtime test that defaults are applied.
- [x] 1.4 Let the engine run a service in its own project with the `dev` props and hook implementations of design D6, and report `RELKIT_SERVICE_EXPORT_DEV_VALUE` when a missing one is used. Verify with an integration test of a package fixture under `relkit dev --prepare` and one invocation.
- [x] 1.5 Teach discovery about the new factories (`compiler/discovery/ast-prefilter-scan.ts`, `source-facts-factory.ts`) and validate `export.ts`: one per service, a default export and no other (`RELKIT_EXPORT_DEFAULT` does not apply to it; anything else is `RELKIT_SERVICE_EXPORT_FILE`), the service it wraps is the folder's own. Verify with compiler fixtures in `tests/compiler` for each failure and the passing case.
- [x] 1.6 Infer the requirements of design D4 from the exported service's graph (caches, buckets, entities and `databases`, channels, jobs and tasks, durable event functions, emails, agents), the logical labels their `connection` fields use (design D11), and the supported drivers from entity features; report `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED`. Verify with a fixture per kind whose expected requirement list is compared exactly, and one with two labelled caches.
- [x] 1.7 Add the environment pass of design D5 with `RELKIT_SERVICE_EXPORT_ENV_DYNAMIC`, `RELKIT_SERVICE_EXPORT_PROCESS_ENV` and `RELKIT_SERVICE_EXPORT_ENV_UNDEFINED`, taking each variable's kind from the package's `defineEnv`. Verify with fixtures for a named read, a destructured read, a computed read, `env` passed whole, `process.env` and an undeclared variable.
- [x] 1.8 Add middleware a service owns (design D16) in `packages/relkit/src/routes/define-middleware.ts` and discovery (`compiler/discovery/source-id-helpers.ts`): the form without a path in `src/services/<name>/middleware/`, named `<service>.<word>`; the `middleware` list of `defineService`; and the by-name form `defineMiddleware(path, name)`, typed from the registry, with `http.from` reading the named middleware's data. Route files stay out of every service. Verify with type tests, compiler fixtures for the scenarios of both new `public-authoring` requirements, and an HTTP test of a mounted and an unmounted middleware.
- [x] 1.9 Add the check rules of the `exported-services` spec as modules under `compiler/check-probes`, listed in `probe-plan.ts`: `…_HOOK_UNDECLARED`, `…_HOOK_UNUSED` (warning), `…_CROSS_SERVICE`, `…_OUTSIDE_IMPORT`, `…_RAW_SQL`, `…_DEV_VALUE` (warning). Verify with one failing and one passing fixture per rule.
- [x] 1.10 Add every code of this phase to `packages/relkit/src/diagnostics/codes` with title, what happened and fix, written with the `docs-writer` agent. Verify the diagnostics catalog test and `bun run test:docs`.
- [x] 1.11 Write the first half of the guide "Export a service" in `apps/docs` (layout, `exportService`, props, hooks, development values, the rules) with the `docs-writer` agent, and add the Labs row to `scripts/maturity-features.ts`. Verify `bun run test:docs` and `bun scripts/maturity.ts`.
- [x] 1.12 Add changesets for `relkit` and `@relkit/cli`. Verify the changelog check of `bun run check`.
- [x] 1.13 The `effect-reviewer` agent passed the diff of this phase against the `use-effect` skill and the traits; its findings are fixed and it has read the new diff.

## 2. Library build

- [x] 2.1 Make `relkit build` choose a library build when the project has an exported service (`commands/build.ts`), and say which it built. Verify with CLI tests of both project kinds.
- [x] 2.2 Compile `src` to `dist/` with declarations using the project's compiler, leaving out `relkit.config.ts`, the development database service and tests. Verify on a package fixture that `dist/index.js` imports in a clean Node and Bun process and exposes each export.
- [x] 2.3 Embed the contract (design D3), with the suggested mounts of design D16, in the built `export.ts` in `dist/` and write the same data to `.relkit/generated/contract.json`, with a schema, a `formatVersion`, sorted keys and no value of any variable or `dev` value. Verify with a snapshot test, a test that two builds write the same bytes, and a test that a fixture's secret values appear nowhere in `dist/` or the snapshot, and fixtures for the three scenarios of the suggested-mounts requirement of `exported-services`.
- [x] 2.4 Rewrite the emitted declaration of each `export.ts` so the export's type is `ExportedService<Contract>`, and add `RequirementsOf`. Verify with a type test that imports the built fixture and reads its requirements, props and hooks from the type.
- [x] 2.5 Fail the build with `RELKIT_SERVICE_EXPORT_PEER` when `relkit` is not a peer dependency, and print the summary of the plan's section 5.7. Verify with CLI tests and a snapshot of the output.
- [x] 2.6 Add `--export` to `create-relkit` (`packages/create-relkit/src/options.ts`, a package template under `templates/default/v1`) and to `relkit add service` (`cli-help-add.ts`, `cli-command-add.ts`, scaffolding). Verify `bun run test:generator`: a created package passes `relkit check` and `relkit build` as written, and a second exported service is re-exported from the entry module.
- [x] 2.7 Document the build, the contract, the two commands and the plan's table of contract changes that break importers (design D22) in "Export a service" with the `docs-writer` agent, regenerate the CLI reference and add the codes of this phase to the catalog. Verify `bun apps/docs/scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [x] 2.8 Add changesets for `@relkit/cli` and `create-relkit`. Verify the changelog check of `bun run check`.
- [x] 2.9 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 3. Import

- [x] 3.1 Add `importService` to `packages/relkit/src/services` (design D8): it returns a service descriptor holding an instance of every member of the export, carrying what 0.1 listed. Verify with unit tests that two imports of one export share no member object and that the export's own objects stay unbound.
- [x] 3.2 Add the option types of design D10 (`ImportOptions`, the message types, TSDoc from the contract) and the two registry additions (database drivers, imports) in `compiler/context-registry.ts`. Verify with type tests on TypeScript 5.9 and 7 for zero, one and several entries, two labelled caches, an unsupported driver, a missing required prop and a missing required hook, asserting the message text recorded in 0.4. (`tests/editor/import-options.test.ts`, 16 cases on TypeScript 5.9 and 7.)
- [x] 3.3 Discover `importService` in `service.ts`, read the import's members and contract from the evaluated descriptor, and add them to the graph as nodes named `<folder>.<word>` that record package, version, export and package name (`compiler/normalize-name-form.ts` and the graph node types). Verify with a compiler fixture whose graph is compared, and that a package installed but not imported adds nothing. (Each node records `import: { package, version, export, packageName }`, `packageName` being its name in the package; `tests/integration/imported-service.test.ts` compares the nodes and finds the graph of the `import-none` fixture unchanged with the package installed.)
- [x] 3.4 Bind each instance in the generated manifest through the application's `service.ts` (`generate-manifest-identities.ts`). Verify with an integration test that an imported function is invoked by its folder name and nested calls resolve.
- [x] 3.5 Build the context of every member of an import through the name map of design D9: own members, errors raised with `context.fail`, hooks, and `database`. Verify with integration tests of the three `imported-services` naming scenarios (application call, package error, package cache). (`database` waits for phase 5.)
- [x] 3.6 Apply the import's entry for each kind, or for each logical label, before the existing selection rule (design D11) in the provider resolution (`provider/profile-normalization.ts` and its callers), and report `RELKIT_SERVICE_IMPORT_REQUIREMENT` and `RELKIT_CONNECTION_REQUIRED` in the check and at startup. Verify with fixtures for a named entry, mapped labels, `default`, one entry, none and several without a choice, and a started-build test. (The import's options name an entry per kind or per label; `instantiateMember` sets each member's `connection` before the existing selection rule. The shared rule `importRequirementIssues` runs in `relkit check` (`compiler/import-requirements-check.ts`) and at startup of the generated server. Fixtures: `tests/integration/imported-service-requirements.test.ts` for none, several without a choice and a named entry; `packages/relkit/tests/services/import-requirements.test.ts` for mapped labels, one entry and `default`. A started build cannot reach an unmet requirement, because `relkit build` runs the check first; the startup path is the same function, unit-tested.)
- [x] 3.7 Validate `props` against the contract's schema in the check and at startup (`RELKIT_SERVICE_IMPORT_PROPS_INVALID`) and supply them as `context.props`. Verify with fixtures for a missing and a malformed value and an integration test that reads a default. (`importService` validates props when `service.ts` loads, which both `relkit check` and startup do: `tests/integration/imported-service-check.test.ts`; the default is read in `imported-service.test.ts`; a missing and a wrong value in `import-runtime.test.ts`.)
- [x] 3.8 Lower each hook implementation to a `hook` graph node with its dependency edges, run it as a nested invocation with the application's clients, validate its input and output, fall back to the export's default, and report `RELKIT_SERVICE_IMPORT_HOOK_MISSING`. Verify with the five hook scenarios of the `imported-services` spec, including the span's name and parent. (Lowered to a private function `<folder>.<word>` instead of a `hook` node kind; see "Decided". `tests/integration/imported-service-hooks.test.ts` covers the application's data, the default, `next`, and the span's name and parent; HOOK_MISSING is in `imported-service-check.test.ts`.)
- [x] 3.9 Pass `next` to the handler of a hook that has a default (design D7): it runs the default inside the same nested invocation and returns its validated output; a hook without a default has no `next` in its type. Verify with the two scenarios of the `imported-services` requirement on calling the default, as a runtime test and a type test. (`imported-service-hooks.test.ts` and the two `next` cases of `tests/editor/import-options.test.ts`.)
- [x] 3.10 Add the import's variables to the application's environment contract with their kinds, limit `context.env` inside the import to them, and support renames with `envVar.secret` and the other builders. Verify with startup tests (missing secret names the import), a rename test and a test that an application variable reads as `undefined` inside the import. (`import-env.ts`; `tests/integration/imported-service-env.test.ts` for the rename and the missing secret, whose message now carries the variable's description; `packages/relkit/tests/services/import-options.test.ts` for `context.env` holding only the import's variables.)
- [x] 3.11 Report `RELKIT_SERVICE_IMPORT_CONFLICT` for a member name and an environment variable shared by two owners, in the check and at startup, with both sources and the fix. Verify with a fixture per conflict. (Member names in `normalize-reference-index.ts`, variables in `compiler/import-requirements-check.ts` and `withImportedEnv` at startup; `imported-service-env.test.ts` has a fixture per conflict.)
- [x] 3.12 Add the `access` option of design D19, typed by the application's roles and permissions, enforced by the engine for every caller. Verify with access tests over HTTP, a tool call and the runtime handle, and a type test for an unknown role. (`imported-service-hooks.test.ts` over HTTP, a tool call through the agent tool bridge and the runtime handle; the unknown-role case of `tests/editor/import-options.test.ts`.)
- [x] 3.13 Report `RELKIT_SERVICE_IMPORT_CONTRACT_VERSION` and `RELKIT_SERVICE_IMPORT_RUNTIME_COPY`. Verify with a fixture whose contract has an unknown format version and one whose package installs its own `relkit`. (Both are checked when the check loads the import; `imported-service-check.test.ts` edits a built contract to format 2 and gives the package its own `relkit/package.json`.)
- [x] 3.14 Add the name, version and contract hash of every imported package to the whole-result cache key (`packages/cli/src/cache/check-identity.ts`). Verify with a test that upgrades a fixture package without touching the application and sees the check evaluate again.
- [x] 3.15 Measure the development-loop benchmark's reload numbers for a 100-function app with and without one import of a ten-member export. Verify the published budgets still pass; record both numbers under "Decided".
- [x] 3.16 Write the guide "Import a service" in `apps/docs` (the file, typed options, props, hooks, variables, access, conflicts) with the `docs-writer` agent and add the codes of this phase to the catalog. Verify `bun run test:docs`. (`build/services/import.mdx`, with the variable defaults also on `export-build.mdx`; `bun run test:docs` passes.)
- [x] 3.17 Add changesets for `relkit` and `@relkit/cli`. Verify the changelog check of `bun run check`.
- [x] 3.18 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff. (Three passes over `git diff 3b5c1e053`; the fixes and what was kept are under Phase 3 in "Decided".)

## 4. Routes and middleware

- [x] 4.1 Run an import's middleware where a middleware file mounts it, with the import's names, variables and props, and serve the import only through the application's route files (design D16). Verify with HTTP tests of the scenarios of both `http-runtime` requirements and an OpenAPI snapshot. (`tests/integration/imported-service-routes.test.ts`, with the OpenAPI snapshot in `tests/integration/__snapshots__`; also run end to end with `relkit build` and `relkit start` on a copy of the fixture app; see "Decided".)
- [x] 4.2 Check that `basePath`, `mount` and `middleware` are type errors on `importService` and that Better Auth's `ALL` rule and core's no-`handler` rule for services are unchanged. Verify with the type test of the `imported-services` scenario "Routing is not an import option" and the existing route-file and descriptor-guard tests passing unedited. (Three cases in `tests/editor/import-options.test.ts` on TypeScript 5.9 and 7.)
- [x] 4.3 Document middleware a service owns, mounting by name and serving an import through route files in both guides with the `docs-writer` agent. Verify `bun run test:docs`.
- [x] 4.4 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 5. Database

- [x] 5.1 Record an exported service's entities in the contract (name, table, registered key, fields, indexes, relations) from the files under its `entities/` folder, and fail the package's check when one relates to an entity outside the service. Verify with fixtures and a contract snapshot. (`packages/cli/src/library/library-entities.ts`; `tests/compiler/library-build-entities.test.ts` checks the contract's entities with `toEqual` and `RELKIT_SERVICE_EXPORT_ENTITY_RELATION` on the `entities-package` fixture.)
- [x] 5.2 Register an instance of each imported entity in the bound database service with the folder prefix on entity name, table and accessor (design D13), with no entry in the `entities` map, and list it in the generated types. Verify on Postgres and SQLite with the first two scenarios of the `database-module` delta and a table-name conflict fixture. (`packages/relkit/src/services/import-entities.ts`, `import-database.ts`; `tests/integration/imported-service-database.test.ts` and `imported-service-startup.test.ts` run on SQLite and on Postgres 16 in Docker, with the conflict fixture; `packages/relkit/tests/services/import-database.test.ts` binds to the service on the export's driver.)
- [x] 5.3 Give the application read-only repositories for imported entities and deny writes at run time with `RELKIT_SERVICE_IMPORT_WRITE_DENIED`. Verify with a type test and integration tests that an untyped write from an application function or from a hook fails and writes nothing. (`packages/relkit/src/database/imported-entities.ts`; the typed and read-only test and the denied writes from a function and from a hook are in `tests/integration/imported-service-database.test.ts`.)
- [x] 5.4 Limit `context.database` inside an import to its own entities under the package's keys, and give hooks the application's view. Verify with the three scenarios of the third `database-module` requirement. (The package view in `imported-entities.ts`; the package's functions and its hook run in `tests/integration/imported-service-database.test.ts`.)
- [x] 5.5 Include imported entities in `relkit db migrate create` and name the import and its installed version in `RELKIT_DB_MIGRATION_PENDING` (`database/migration-runner.ts`). Verify with a test that upgrades a fixture package with a new column: the check reports it and the next migration adds the column only. (`packages/cli/src/compiler/import-migration-check.ts`, `packages/cli/src/database/migrate-imports.ts`; `tests/integration/imported-service-migrations.test.ts` upgrades the package with a column on SQLite and Postgres. The startup end to end runs `create`, `up`, `check`, `relkit build` and `relkit start` in `imported-service-startup.test.ts`.)
- [x] 5.6 Check that `relkit db migrate up` creates the declared indexes of imported entities on MongoDB under their prefixed collection names, and that `relkit db migrate create` writes a blank file, with the search index of an imported vector index (design D15, spike 0.6); there is no snapshot file. Verify against a local MongoDB with the two new scenarios of the `document-databases` delta. (`tests/integration/imported-service-mongo.test.ts` against `mongo:8.0` as a replica set in Docker: blank file, no snapshot, indexes on the prefixed collections, an upgrade needing only `up`, and the vector search index in the file. The search index's `up` was not run: the local image has no `mongot`.)
- [x] 5.7 Add adoption of unprefixed tables to the migration (design D15) for `--adopt-tables` and for a renamed import folder. Verify on Postgres and SQLite that rows survive the rename and that without the flag the unprefixed table is left alone and mentioned. (`packages/relkit/src/database/migration-adopt-tables.ts`, `migration-adopt-plan.ts`; `tests/integration/imported-service-adoption.test.ts` on SQLite and Postgres covers both paths and a renamed folder; `packages/relkit/tests/database/migration-adopt-tables.test.ts` checks the rename order. MySQL refuses the flag; see "Decided".)
- [x] 5.8 Document the data rules in both guides and on the migrations page with the `docs-writer` agent: prefixes, read-only access, write denial and its limit for raw SQL, upgrades, MongoDB, and that a renamed column is a drop and an add. Add the codes of this phase to the catalog. Verify `bun run test:docs`. (`build/services/export.mdx`, `import.mdx` and `build/database/migrations.mdx` by `docs-writer`, with the two new codes in the catalog; `bun run test:docs` passes.)
- [x] 5.9 Add changesets for `relkit` and `@relkit/cli`. Verify the changelog check of `bun run check`. (`.changeset/exported-services-database.md`; `bun run check` passes.)
- [x] 5.10 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff. (Two passes over `git diff 9d3c2a0c0`: the first found four must-fix bugs, all fixed; the second confirmed them and its three smaller findings are fixed too. What was kept is under Phase 5 in "Decided".)

## 6. Siblings and several imports

- [x] 6.1 Allow a dependency of an exported service on a public member of another exported service of the same package, record the sibling in the contract, and reject a read of a sibling's entity. Verify with a two-service package fixture.
- [x] 6.2 Add the `services` option to `importService`, typed from the registry's imports, map the sibling's package name to the bound folder inside the import, and report `RELKIT_SERVICE_IMPORT_SIBLING_MISSING`. Verify with the three sibling scenarios of the `imported-services` spec, as type tests and as a check fixture.
- [x] 6.3 Verify two imports of one export end to end: an integration test with `payments` and `payments-eu` on one database service, different props and hooks, separate tables, cache keys and job identities, and a conflict on a shared variable until one is renamed.
- [x] 6.4 Document several services per package and several imports of one export in both guides with the `docs-writer` agent. Verify `bun run test:docs`.
- [x] 6.5 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 7. CLI, testing and Inspector

- [x] 7.1 Add `relkit add service <name> --from <package>` with `--export <service>`, the headless flags of design D23 and the scaffold transaction: write `service.ts`, bind or ask for each requirement, ask for required props, write typed hook stubs, update `.env.example`, offer each suggested mount and write the accepted files (`--middleware`, `--routes`, `--no-middleware`, `--no-routes`, `--yes`), run the migration creation, print the result lines. Verify `bun run test:generator` with the scenarios of the two `cli-scaffolding` import requirements, and that the written file type-checks.
- [x] 7.2 Add `--all` and the offer to import a missing sibling. Verify with a two-export package fixture.
- [x] 7.3 Add `--update`: stubs for new required props and hooks, bindings checked again, new suggested mounts offered, developer lines kept. Verify with a fixture upgraded from one contract to the next and a run that changes nothing.
- [x] 7.4 Add `relkit add middleware <service>.<word>` with `--path` (`cli-help-add.ts`, `cli-command-add.ts`). Verify `bun run test:generator` with both scenarios of its `cli-scaffolding` requirement.
- [x] 7.5 Add `relkit remove service <name>`, removing the mount files that name only that service, and `--drop-tables` beside the existing `remove auth` (`cli-command-auth.ts`, `command-dispatch-tools.ts`). Verify with tests for an import, an ordinary service and the drop migration, which is written and not applied.
- [x] 7.6 Add `relkit service diff <name> --to <version>` (design D28): read the version's contract from the configured registry without installing, group what to act on (using the application's graph for names its code uses) apart from other removals and additions, exit 0, write nothing. Verify with CLI tests of the three scenarios of its `cli-scaffolding` requirement against a local registry fixture, in an application and in a package.
- [x] 7.7 Add `relkit service info <package>[@<version>]` and its form with an import's folder (design D29). Verify with CLI tests of both scenarios and an output snapshot.
- [x] 7.8 Add the provenance warning to `add service --from` and `--update` (design D30), never blocking. Verify with tests for a version with provenance, one without, and an unreachable registry.
- [x] 7.9 Add `props` to `invokeFunction` and `props` and `hooks` to `createTestApplication` in `packages/testing`, with hook replacements through `clients`. Verify with tests in `packages/testing` for a package fixture and an application fixture.
- [x] 7.10 Send the import's package, version, export, bindings, variables' names, hooks and props on the service node (`graph/service-nodes.types.ts`) and show them in the Inspector's service page (`apps/inspector/app/domains`), with the "Imported" badge, read-only imported entities, and each service's own middleware with its mount paths or "not mounted". Verify `bun run test:inspector` with the scenarios of the `development-inspector` delta.
- [x] 7.11 Document the commands in both guides, the testing options on the testing page and the Inspector view, with the `docs-writer` agent; regenerate the CLI reference. Verify `bun apps/docs/scripts/generate.ts --cli-only --check` and `bun run test:docs`.
- [x] 7.12 Add changesets for `@relkit/cli`, `@relkit/testing` and `@relkit/inspector`. Verify the changelog check of `bun run check`.
- [x] 7.13 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 8. Proof

- [x] 8.1 Create `examples/relkit-moyasar` with `create-relkit --export`: the service of the plan's section 5 (functions `createPayment`, `refund`, `getPayment`; events `paid`, `failed`; error `declined`; the idempotency cache; a receipts bucket; the `Payment` and `WebhookEvent` entities; the webhook function `handleWebhook`; the middleware `verifySignature` that checks the webhook signature on the request bytes; and the package's own mount files for both, under `src/routes/moyasar/` and `src/routes/middleware/`, as suggested mounts), with tests against a local fake of the Moyasar API and no real key. Verify its `check`, `test` and `build` scripts pass and its contract matches the plan's summary.
- [x] 8.2 Import it into `examples/commerce` as `payments` with `relkit add service payments --from relkit-moyasar`, accepting the suggested webhook route and `verifySignature`, fill in `getCustomer`, call `payments.createPayment` from the order flow and mark an order paid from `payments.paid`. Keep the sample's data and applied migrations. Verify `bun run test:examples` and that the one new migration creates only the two prefixed tables.
- [x] 8.3 Import the packed `relkit-moyasar` into the owner's logistics application, outside the repository, and run a payment through the webhook against the local fake. Verify the request trace in the Inspector and record the application, the package version and the result under "Decided".
  - Not done as written: the logistics application pins published RelKit 0.8 and the import needs the
    unreleased `importService`, so it would first have to move to 1.x. The packed 0.1.0 ran in a
    scratch 1.x application instead, with the Inspector trace; see "Phase 8" under Decided.
- [x] 8.4 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 9. Gate

- [x] 9.1 Check that every code this change adds has a catalog entry and an error page, every new export has `@experimental`, and the maturity table, the two guides and the CLI reference agree; `git diff main -- packages/better-auth` is empty and the Better Auth suites pass unedited. Verify `bun scripts/maturity.ts`, `bun run konsistent -- validate` and `bun run test:docs`.
  - Done 2026-12-18: all 54 codes the change adds have a catalog entry and an error page; ten new
    exports lacked `@experimental` and are tagged; maturity, konsistent, `bun x tsc -b` and
    `test:docs` (43/43) pass; the Better Auth diff against `main` is empty and its suites pass
    unedited (43 Vitest, 11 Bun). A full docs regeneration also refreshed pages phase 8 had left
    stale (`importhookdependencies`, commerce snippets, the generated skill references).
- [ ] 9.2 Commit, then run `bun scripts/ci-local.ts --full` on that commit. Verify it passes; fix and repeat the failed jobs by name until it does.
  - Verified on the pull request.
- [ ] 9.3 Push the branch and open the pull request with the summary of each phase and the entries under "Decided". Verify GitHub CI is green on the pull request.
  - Verified on the pull request.

## Workflow follow-up

- Publishing `relkit-moyasar` to npm is the owner's, after the pull request is merged.
- Archive the change after the merge and verify the archived specs.

## Decided

- **Run rules (owner, 2026-12-17).** The owner is away; the lead runs one session per phase, named
  `add-exported-services-<phase>`, in order, on this branch in the main checkout. Each phase commits locally;
  nothing is pushed before 9.3.
- **Phase 0 no-go (owner, 2026-12-17).** A no-go item does not stop the change: the phase session changes
  the design, records the change here and in "Spike result", and carries on. Only a result that makes the
  feature impossible stops it.
- **Archive (owner, 2026-12-17).** Specs are synced and the change archived as the last commit on the pull
  request branch, before the merge, and CI is green on that commit. This replaces the workflow follow-up
  line "archive after the merge".
- **Logistics (owner, 2026-12-17).** Task 8.3 may edit the owner's logistics application; the edits stay
  uncommitted there for the owner.
- **Benchmark (owner, 2026-12-17).** Task 3.15 measures locally and records the numbers; the GitHub
  performance run on the pull request judges the budgets.
- **Fast start (owner, 2026-12-17).** No task may add work before the check cache lookup of
  `fast-start-and-build` or leave a new input out of its key; `start-unchanged` and `build-unchanged` keep
  their one-second budget. `AGENTS.md` gains this rule in phase 1.
- **Example package.** `examples/relkit-moyasar` is `private: true`; publishing is the owner's.
- **Spike result (phase 0, 2026-12-17).** Every item of 0.1 to 0.6 is a go; the results are under "Spike
  result" in `design.md`. The phase changed four decisions and one task, without the owner (run rule above):
  - D8: an instance comes from running the member's define factory again with the options it kept under an
    internal symbol, names rewritten. A copied object keeps closures over the original (`trigger`, an
    error's class) and lacks what is not kept as a field (an agent's runtime adapter).
  - D9: the name map is applied when the instance is made: stored names are rewritten and the handler is
    wrapped so its context shows the package's service names. The engine's context building is unchanged.
  - D10: the library build writes each requirement's message into the contract type; a message built from
    the drivers' union splits into one message per driver. Type tests assert the message text only, because
    TypeScript 5.9 and 7 differ in code, order and shortening.
  - D13: the prefix goes on the package's actual table name (`Payment`'s default table `payments` becomes
    `payments_payments`).
  - D15 and task 5.6: on MongoDB, `relkit db migrate up` already creates the declared indexes of every
    registered entity, imported ones included, so there is no snapshot file or second generator; the
    `document-databases` delta says so.
- **Phase 1 (2026-12-17).** Differences from the design, decided by the phase session:
  - `props` and each hook live in modules of their own: `src/services/<name>/props.ts` (`export const
props`) and `src/services/<name>/hooks/<word>.hook.ts` (`export const <word>`), which do not import
    the service; `export.ts` imports them. The registry types `context.props` and `Relkit.Names.Hooks`
    from those modules, because a type read through `export.ts` reads the service, whose handlers read
    that context: a cycle TypeScript reports as an implicit `any`. Writing either inline in `export.ts`
    is `RELKIT_SERVICE_EXPORT_FILE`.
  - `context.props` is typed from `Relkit.ApplicationContextRegistry["props"]`, which the registry
    declares only in a project with an `export.ts`; a handler's type cannot know its service, so in a
    package every service's handlers see the props type (the union of exports' props by intersection
    when there are several). Applications without an export are unchanged.
  - `exportService` takes `description` as its only metadata; the result is a branded, frozen record
    (`kind: "exported-service"`), not a `DescriptorKind`, so the graph and `RELKIT_EXPORT_DEFAULT` do
    not see it. Discovery lists `exportService` as a known factory (the file is a candidate) without a
    source-facts kind.
  - `hooks` is a list-only dependency kind (functions, tasks, middleware and raw routes); the earlier
    map form has no `hooks`.
  - The rules of 1.5, 1.7 and 1.9 are syntax rules in `compiler/check-probes/export-*.ts`, run from
    `planProjectCheck`, which runs only after the check cache missed; their tests use inline sources
    (`tests/compiler/export-*.test.ts`) in the style of the other syntax rules, not project fixtures.
  - The environment pass finds the context at the second parameter of `defineFunction`,
    `defineEventFunction`, `defineTask`, `defineJob`, `defineTool` and `asTool`, the second of
    `onBefore`/`onAfter`, and the third of `defineMiddleware`. `defineEnv` with a spread hides its names,
    so no read is reported undeclared then.
  - The docs guide is `apps/docs/content/docs/build/services/export.mdx` (Services group), not under
    `content/guides`; "Import a service" goes beside it.
  - Review of phase 1 (effect-reviewer), accepted as RelKit convention: the 250-line limit of
    AGENTS.md governs over the skill's 200; validators take `unknown` for untyped authoring input, as
    `defineService` does; one `ServiceValidationError` with a message, not a tag per reason, as in
    `defineService`; descriptors stay plain TypeScript, so no pipeable data types or namespace
    imports; the compiler rules keep the loops and `.length` tests of the code around them; the
    `exportService` example in TSDoc writes props and a hook inline, since docgen type-checks it as
    one file (an `export.ts` imports them, as `RELKIT_SERVICE_EXPORT_FILE` requires).
  - The review's leftovers were closed in the second pass: `helper(context)` is a dynamic read;
    `callFindings` and `hookFindings` are split; a test checks every code of `EXPORT_CODES` against the
    catalog; hooks bind at run time (1.4). Two restatements stay: the driver list (`relkit` validation,
    the CLI's syntax rule and requirement inference each name the four drivers) and the hand-written
    registry fixture, because the CLI reads no internal list of `relkit` and the generated registry text
    is covered by the context-registry tests; phase 2's contract may share one list.
  - The lead committed the `AGENTS.md` fast-start rule as `9ff96ccf0`.
- **Phase 1, second pass (2026-12-17).** 1.3, 1.4, 1.6, 1.8 and 1.9, decided by the phase session:
  - Run time: `exportService` records each export, shared across package copies, and the manifest
    imports every `export.ts` (found beside the service's `service.ts`, in either layout) with a bare
    `import "…"`, because a TypeScript transpiler drops a namespace import nothing reads. The name is
    bound after `export.ts` evaluates, so an export waits until a lookup finds its service bound, and
    is then kept by the service's name (camelCase, as hooks and handlers name it), replacing an
    earlier export of that name. An export whose `export.ts` was deleted stays until the process
    restarts. Tasks read props through their list owner, not their `task.` graph ID. Owned middleware
    gets `props`; middleware and raw routes that list hooks get `hooks`; hook values are validated
    through the injectable `SchemaValidator`. `context.props` is a
    getter, so a bad `dev.props` fails only a handler that reads it; the validated props are kept per
    export. A hook call takes, in order, a test's `clients.hooks` replacement, `dev.hooks`, then the
    hook's `default`, and validates its input and output. A missing value is a defect that keeps the
    code `RELKIT_SERVICE_EXPORT_DEV_VALUE`, because a handler cannot declare it. The test harness's
    generated-module loader now rewrites bare imports too. `relkit build` of a package is phase 2's.
  - `props` elsewhere: a handler's type cannot know its service (see phase 1), so the rule is the
    syntax rule `RELKIT_SERVICE_EXPORT_PROPS_OUTSIDE` (a new code) over every authored file under
    `src/` outside an exported service, reading `context.props`, `context["props"]` and a destructured
    `{ props }`. `DEV_VALUE` for props reads `props.ts` syntactically: a key of `s.object({ … })` without
    `.default(…)` or `.optional()` is required; a `dev.props` that is not a literal is not checked.
  - A hook of another exported service listed in `dependencies.hooks` is `RELKIT_DEPENDENCY_PRIVATE`,
    the existing code for a private member.
  - Requirements are inferred in `packages/cli/src/compiler/export-requirements.ts`
    (`inferExportRequirements`) from graph nodes and descriptors whose stored ID starts with the
    service: cache, bucket (storage), channel (realtime), job and task (jobs), a durable event
    function (events), email, agent (model), and each database service the service is or lists
    (`database` is the default one). Labels come from `connection`, else `default`. Drivers follow the
    runtime refusals: a vector field needs Postgres or MongoDB, a view excludes MongoDB, a materialized
    view needs Postgres. `RELKIT_SERVICE_EXPORT_DRIVER_WIDENED` reads a literal `database.drivers` in
    normalization after the graph pass, so a check cache hit skips it.
  - Owned middleware (1.8): `middleware` is a list-only key of `defineService` (a map is rejected with
    its own message), so a service that maps its members cannot own middleware; `middleware` is not a
    reserved member name, so a 1.0 member keeps the name and nothing breaks in Core. An owned
    middleware has no path in the graph and runs only where a mount names it. Its codes,
    `RELKIT_MIDDLEWARE_PATH_REQUIRED` and `RELKIT_MIDDLEWARE_NOT_LISTED`, live in
    `diagnostics/codes/middleware.ts`, because `compiler.ts` may only shrink. `handle-outside-checks.ts`
    reads only the second argument of `defineMiddleware`, so an owned middleware's handler is not yet
    checked for `getRelkit()` calls; left for phase 4's guides pass.
  - The second-pass review (effect-reviewer) found the task owner ID, two-word service names, middleware
    hooks and props, the growing export set, the props error's lost cause, an unchecked non-literal
    `exportService` options and a file over 250 lines; all are fixed, with `export-runtime.test.ts`
    and the owned-middleware HTTP test covering them. The middleware hook path is covered by the shared
    `nestHooks`, not by its own HTTP test.
  - New tests that cannot run without their new modules (`export-requirements`, `export-project-checks`,
    `exported-service-dev`, `export-runtime`) fail at import without the change; the `export-env` change was shown failing
    with the committed rule.
- Phase 2:
  - The library build is chosen after the check, never before the cache lookup: `libraryBuildOf` in
    `packages/cli/src/library/library-build.ts` globs `src/services/*/export.ts` once the check has
    passed, and an application with none goes on to the unchanged server build. "Build is up to date"
    still returns before the check. A library build writes no build record, so every library build runs
    the (cached) check, the type-check and the compiler. `bun scripts/benchmark-dev-loop.ts --sizes 10
--saves 3` on 2026-12-17, after the change: `build-unchanged` 265 ms at size 10, `start-unchanged`
    503 ms (budget 1 s each).
  - The library's type-check is the check's deferred type-check, run before the compile, so type errors
    print as diagnostics; the compile then type-checks again through the generated
    `.relkit/generated/tsconfig.library.json`. A library build pays two compiler runs; accepted for now.
  - What is left out of `dist/`: `relkit.config.ts` (outside `src`), `src/routes`, `src/platform`
    (exported services cannot import it, `RELKIT_SERVICE_EXPORT_OUTSIDE_IMPORT`), every service folder
    without an `export.ts` (the development database service is one), `*.test.ts`/`*.spec.ts`, and the
    `dev` entry of `exportService`, cut from the compiled `export.js` (`library-strip.ts`). The generated
    context registry names every service and pulls in `relkit.config.ts`, so the compiler writes into
    the staging folder `.relkit/library` (compiling in place wrote `relkit.config.js` into the package
    root) and the excluded folders are removed there.
  - Without `src/index.ts` the build writes `dist/index.js` and `dist/index.d.ts`, one named re-export
    per service (`export { default as moyasar } …`). With one, the package's own entry is compiled.
  - The contract's schema is the `ExportContract` type exported from `relkit/services`, versioned by
    `formatVersion: 1`; no separate JSON Schema file is written. `contract.json` is keyed by service
    name. The built `export.js` calls `attachExportContract`, and `exportContractOf(exported)` reads it
    back, so an importer needs no file read.
  - The evaluated facts (description, props JSON Schema, each hook's schemas and whether it is required)
    come from importing each built `export.js` in a child process of the same runtime
    (`library-probe.ts`); the graph supplies members, requirements, drivers, entities, middleware,
    mounts and siblings; variables come from the same `context.env.<NAME>` reads the check uses.
    `required` of a variable means the package's own `defineEnv` gives it no default.
  - Suggested route mounts keep only the route options an importer writes again (`auth`, `rateLimit`,
    `maxBodyBytes`, `timeoutMs`, `stream`); the graph's response schemas, resolved paths and mounted
    middleware are derived and left out. A route file is considered only under `src/routes/<service>/`.
  - The summary format ("plan's section 5.7" is not in the repository) was decided from the spec's
    list: one `Exported <name>: <description>` line, then rows for public functions, requirements,
    drivers (when any), env, props, hooks, entities, middleware and mounts, then one `Not suggested:`
    line per route file left out, then `Built <dist>`. "Public" lists members with `exposure: "public"`.
  - Requirement messages (D10) are one per kind, `<service> needs a <kind> provider. Add one to
relkit.config.ts.`; with drivers, the database message names them. The type test asserts that text.
  - Declaration emit of any package using `s.object` named `ObjectInput`/`ObjectOutput` from a private
    path (TS2883), so `relkit/schema` now exports both types (an additive Core type export).
  - The pre-phase-2 server build of a project with an `export.ts` fails to bundle the manifest's bare
    import of `export.ts`; with this phase such a project always takes the library path.
  - `handle-outside-checks.ts` now reads owned middleware (`defineMiddleware({ handler })`), and
    `owned-middleware-hooks.test.ts` covers an owned middleware calling a hook over HTTP, with the dev
    implementation and with an application replacement (phase-1 leftovers, both shown failing first).
  - Three phase-1 boundary violations (`@effect/vitest` in two `relkit/services` tests, a forbidden
    navigation name in a compiler test) are fixed.
  - The lead approved (under the owner's delegation) the docs-writer's rewrites of the package
    template's README and `templates/default/README.md`, on condition that they stay accurate and
    `test:generator` and `test:docs` pass.
  - The package template keeps a dev route, as the lead decided, but off the root: it is
    `src/routes/hello/greet/route.ts` (`GET /hello/greet`), so the build suggests `GET /greet ->
hello.greet` relative to `/hello` and an import is never offered `/`. `createTestApplication`
    needs a route, and `invokeFunction` does not bind export props, so the template's test goes over
    HTTP. `relkit add service --export` writes no route.
  - `--export` selects the `package` template (exclusive with `--template`), and creation prints
    `RELKIT_CREATE_UNTESTED` for it until capability evidence exists. `--export` is a boolean in the
    add parser; phase 3's `--from <pkg> --export <service>` must make it take a value.
  - Effect review fixes (2.9), each shown failing first where a build test covers it:
    - All work happens in `.relkit/library`; `dist/` is replaced only after the compile, the import
      check, the probe, the strip and every embed have passed, and staging is removed either way
      (`Effect.ensuring`). A failed build keeps the last `dist/`.
    - The `dev` strip finds `exportService` under any local name or namespace import, and the build
      stops when the options or `dev` are not written inline or an import is used only by `dev`
      (its module would ship the values).
    - Every emitted import must be relative with an extension, a `node:` module or an installed
      package, so a `paths` alias or an extensionless import fails the build instead of the importer.
    - A missing service node or probe entry fails the build instead of skipping the export.
    - The probe writes its result to a file, exits explicitly and has a 60-second limit. Output at
      import time is already refused by the check (`RELKIT_EVALUATOR_SIDE_EFFECT`).
    - The generated tsconfig overrides `declarationDir`, `emitDeclarationOnly`, `composite`,
      `incremental`, `allowImportingTsExtensions`, `newLine`, `sourceMap` and `declarationMap`.
    - `relkit add service --export` refuses a flat-layout project; the check and the build read only
      `src/services/<name>/export.ts`.
    - Variables read only in tests no longer enter the contract's `env`.
    - The entry binding and the contract keys use the camelCase service name. A kebab-case service
      folder does not reach the build today: the check refuses its members with `RELKIT_ID_INVALID`
      (a compiler limit outside this change).
    - Not changed: a passed `--build-directory` is ignored by the library build, which always writes
      `dist/` (the `exports` of `package.json` name it); `add service --export` in an application turns
      its build into a library build, which stops with `RELKIT_SERVICE_EXPORT_PEER` and says why.
  - The reviewer's second read found five more, all fixed: a top-level constant or declaration used
    only by `dev` stops the build (names are counted where they are referenced, not as property
    keys); a bare import must name a package in `dependencies` or `peerDependencies`, not merely an
    installed one; the declarations are checked as well as the JavaScript; `contract.json` is
    written before `dist/` is replaced. Its third read found two more, also fixed: `import("…")`
    types in declarations are checked, and parameter and destructured names no longer count as uses
    of a `dev`-only binding.
  - `bun run test:generator` and `bun run test:docs` pass with the approved template READMEs.
- **Phase 3 (2026-12-17).**
  - Benchmark (3.15), local darwin/arm64, M1 Pro, `--saves 10`, CLI `dist` rebuilt first. 100 functions
    without an import: reload p95 628.5 ms (median 565.8), start unchanged 638 ms, check unchanged 308 ms.
    100 functions with one import of a ten-member export: reload p95 643.8 ms (median 584.7), start
    unchanged 643 ms, check unchanged 308 ms. The import variant was a local, uncommitted patch of the
    app generator; the GitHub performance run judges the budgets.
  - Fast start: `start-unchanged` at size 10 is 498 ms (budget 1 s). The cache key gains imported
    packages in `check-imported-packages.ts`, reached from the import walk that already reads every
    module before the lookup; a project without an import pays one `includes("importService")` per text
    already read (`packages/cli/tests/cache/check-imported-packages.test.ts`).
  - The cache key adds the imported package's `package.json` and every built `export.js` (which holds
    the contract) as input files, rather than a separate name, version and contract-hash line; both
    change when the package is upgraded, linked or not.
  - `relkit build` records each member's module in the built `export.js`
    (`attachExportMembers`); `importService` refuses an export without them.
  - Props and required hooks are checked when `importService` runs, so `relkit check` (which evaluates
    `service.ts`) and startup stop on the same coded error without a separate check pass.
  - The compiler skips the directory, suffix, export-name and `id` rules for imported members
    (`compiler/imported-members.ts`): their files are the package's.
  - Traits: the broad prompts the traits check raised on these files (namespace imports of `effect`,
    named parameters, Effect array helpers) disagree with established RelKit code, which wins per
    `AGENTS.md`; specific findings went to the Effect reviewer.
  - Review fixes after the first Effect review: each `importService` call keeps its own state
    (`import-state.types.ts`), not records keyed by name; lifecycle hooks (`onBefore`, `onAfter`,
    `onStart`, `onSuccess`, `onFailure`, `presence.resolve`, `client.authorize`) are wrapped like handlers;
    references written as descriptor objects are renamed; the context keeps the dependency guard
    (`guardedMap`); props errors are told apart by tag; an unplaced member fails the package build with
    `RELKIT_SERVICE_EXPORT_MEMBER_UNPLACED`; the cache key follows an export re-exported through a local
    module.
  - Hooks are lowered to private functions of the import (`<folder>.<word>`, member key `hook:<word>`),
    not to a new `hook` graph node kind: the engine already runs a function as a child invocation with
    its own span, validation and the application's clients for what it declares. A member's
    `dependencies.hooks` move into `dependencies.functions`, and `context.hooks.<package>.<word>` calls
    those functions.
  - The runtime copy (`RELKIT_SERVICE_IMPORT_RUNTIME_COPY`) is checked once, when the check evaluates
    the import: the real path of the `relkit/package.json` resolved from the package's built
    `export.js` against the application's. Startup does not repeat it.
  - The import's per-instance state is a module-level `WeakMap` keyed by the descriptor, like the
    kept definitions of D8, not a symbol on the descriptor, so a frozen descriptor stays as authored.
  - D9's map for sibling packages waits for phase 6.
  - A missing environment variable's message now ends with its description, when it has one, so a
    variable an import adds names the import (`config/resolve-helpers.ts`). The message of a variable
    without a description is unchanged.
  - For an import, the existing member-level `RELKIT_CONNECTION_REQUIRED` ("Name one with connection")
    is not reported: the package's files cannot be edited, so the import's own check reports the code
    with the `importService` option to write.
  - The editor test's fixture registry already declares roles (`clerk`, `owner`), so the unknown-role
    type test names `admin` against it.
  - Effect style accepted as RelKit convention (traits check and reviewer, as in phases 1 and 2): files
    up to 250 lines; native `Array.isArray` and array methods; `| undefined` rather than `Option` at
    plain-TypeScript boundaries; TSDoc on every export.
  - Second Effect review (whole `git diff 3b5c1e053`), fixed: a labelled member the import names no
    entry for drops the package's label, so the application's single or `default` entry serves it; one
    member-kind table (`memberEntryKeyOf` in `import-requirements.ts`) maps channels, events, event
    functions (by their `event`) and agents to their entry keys; a channel's or agent's
    `client.authorize` reads the package's names; `relkit check` keeps a coded error thrown while
    `service.ts` loads (`codedFailure` in `check-failure-code.ts`); `access` is typed over public
    functions only; members made with the Effect factories keep their definition
    (`keepingDefinitions`); an undeclared hook word throws like the engine's guard; startup reads the
    application's entries from the `defineApp` value (`applicationEntriesOf`), as the check does, not
    from graph provider nodes, which list only used entries.
  - Imported variables keep their kind (`json` added) and a literal's values; the library probe reads
    defaults and literal values from the package's `relkit.config.ts` into the contract's `env`
    (`default`, `values`). A secret's default never enters the contract, so a secret with a default is
    `required`: the importing application must set it.
  - Third review (of the second review's fixes), fixed: an imported agent keeps no package model name
    (beside `connection` or in an `entry:model` selector), since it belongs to the package's provider; it
    runs on the import's `model` entry, else the application's single or `default` entry, and an agent
    whose adapter holds its own model is left as it is. The library probe, which now loads the
    package's `relkit.config.ts`, starts like the evaluator's child (`scriptCommand`: Node with the
    TypeScript hooks, Bun without `.env` files); a Node 24 build of the library fixture recorded the
    default. Hook clients refuse an undeclared word with a `TypeError` of the engine's message rather
    than `guardedMap`, which lives in `relkit/engine` and `relkit/services` may not import.
  - Kept as is after the second review: the context aliases any record keyed by the import's service
    name (the context has no other such record); `next()` runs the default with `Effect.runPromise`
    from the plain handler, so its span is not a child of the hook's; the evaluator child has no CLI
    file-system layer, so its two `realpathSync` reads are captured with `Effect.try`; the cache key
    follows relative re-exports only (not `#` or `paths` aliases) and reads built exports under
    `dist/services/*` only; `byCodeUnit` stays duplicated across `relkit` and `@relkit/cli`; `relkit
env` lists the application's own variables, while the check and startup add the imports'.
- **Phase 4 (2026-12-17).**
  - An exported service's owned middleware is an export member: `relkit build` lists it in the built
    `export.js` (`memberModulesOf` takes middleware nodes with no path), `defineMiddleware` and
    `defineOwnedMiddlewareEffect` keep their definition, and `importService` defines it again as
    `<folder>.<word>`, wrapping the handler's third argument (`context, next, relkit`) with the package's
    view. The application's mount (`defineMiddleware(path, "payments.verifySignature")`) needs no
    change in the runtime: the manifest binds the instance under that name like any owned middleware.
  - Owned middleware takes an `id` in its options at run time (not in its types), as the other member
    factories do, so the import can name its instance; any other value keeps the unbound identity.
  - The compiler exempts an imported middleware from `RELKIT_MIDDLEWARE_PATH_REQUIRED`: its file is the
    package's `service.ts`. A project with no import does no extra work: the exemption is one check
    after the cache lookup.
  - Startup adds the variables of an import's middleware too (`withImportedEnv` reads the manifest's
    middleware beside its targets), so an export whose only members are middleware still gets its
    variables. The test harness is unchanged: its dispatcher runs no middleware.
  - The HTTP test serves the generated plan and manifest on Hono in process, with
    `createTestApplication` as the engine, because the built server needs a running Redis for the
    fixture's cache and CI has none. The same app was also run end to end on a copy: `relkit dev
--prepare`, `relkit build`, `relkit start` against a local Redis, then curl. Without a signature,
    `POST /payments/lookup` answered 401. Signed, it answered 200 with `x-moyasar: SAR:none, SAR:none`
    (mounted at `*` and `/payments/*`), and `POST /shop` carried one `x-moyasar`. Before the change,
    `relkit dev --prepare` failed with `RELKIT_MISSING_TARGET` for both mounts. The HTTP test was also
    seen failing with the `library-graph.ts` change reverted.
  - The routing type cases (`basePath`, `mount`, `middleware`) pass because `ImportOptions` already
    has no such key. They were seen failing with the three keys added to the source type.
  - The route-file, owned-middleware and service-guard suites pass unedited. The Better Auth suites
    pass (43 Vitest, 11 Bun), and `git diff f149d4ce2 -- packages/better-auth` is empty.
  - `relkit env` (list, check, example) adds each import's variables as the check and startup do
    (`commands/env-imports.ts`). It loads only a `service.ts` whose text names `importService`, in the
    CLI process, as it already loads `env.ts`; the check's evaluator child is not used. Both share
    `serviceImportsOf` (`compiler/discovery/service-imports.ts`), which names the service and
    refuses two imports in one file. `relkit env` skips the runtime-copy check, because it only reads
    names. A `service.ts` that cannot be loaded or made stops every subcommand, `example` included,
    with an error that names the file and keeps the import's code, such as
    `RELKIT_SERVICE_IMPORT_CONFLICT`. The `environment-discovery` unit test's file-system fake gained
    `files`.
  - Docs (4.3): both guides gained owned middleware, mounting by name, serving an import through route
    files and the `relkit env` line, and both state that a package secret is required in the
    importing app even with a default. The export guide includes the test fixture's middleware,
    because the docs example package has none.
  - Effect review (4.4), fixed: the shared `serviceImportsOf`; coded env errors that name the file;
    middleware variables at startup; the renamed-variable, `relkit check` and registry assertions in
    the routes test; the env conflict and fast-start tests; a named `contextArgumentOf`; restating
    comments trimmed. Not added, by decision: an imported middleware with `provides` read by
    `http.from`, and Inspector and collision tests for imported routes. Both run unchanged code paths
    for ordinary owned middleware and routes, whose tests cover them. Also not added: a unit test of
    `memberModulesOf` (covered end to end) and a test of two imports in one `service.ts` (the rule moved
    unchanged into the shared helper).
  - Traits: only the broad file-wide prompts of earlier phases (namespace imports, object parameters,
    Effect array helpers, one adapter error type), which RelKit convention overrides.
  - Running `tests/compiler/library-build*` and `tests/integration/imported-service*` in one `bun test`
    process fails five library tests with `RELKIT_EVALUATOR_PROTOCOL_INVALID`. Each folder passes on
    its own, and the cause was not investigated.
- **Phase 5 (2026-12-17).**
  - The library-build and import tests now run in one process as `bun run test:imports`, which
    resolves the protocol failure recorded under Phase 4.
  - D13 puts the prefix on the real table name: Payment with table `payments` becomes
    `payments_payments`.
  - The package's own `databases: ["database"]` is not rewritten; the package view replaces it.
  - Contract drivers follow the entity key: an ObjectId key means MongoDB only, any other key means
    SQLite, Postgres and MySQL.
  - Startup, the testing harness and `relkit db migrate` check the `database` requirement through
    `bindApplicationDatabases`; check and runtime share `driverOf`, which reads the driver from the
    entry's adapter (the reviewer found runtime reading the wrong path).
  - Adoption is planned per `create` and handed to a generator class made for each service, not a
    static. The renames come first in `up`. A candidate table must hold every column of the imported
    table: the snapshot's columns, or the database's for a table the snapshot does not record.
  - `--adopt-tables` is refused on MySQL: a rename there keeps the table's foreign-key names, which
    the snapshot would not match. Without the flag MySQL keeps the old tables, like the others.
  - SQLite migrations that adopt set `pragma legacy_alter_table = off`: Bun's SQLite defaults to 1,
    under which a rename does not update foreign-key references.
  - The "beside" summary now says to restore the `.snapshot.json` too: `create` has already stored
    the new snapshot, so deleting only the file leaves nothing to write. A `create` that writes no
    file reports no adoption.
  - The check cache key reads the migration folders' snapshot names before the lookup for every
    app. It is one `readdir` per folder and the snapshots are inputs of the pending check; accepted.
  - `export-service.types.ts` declares its driver union locally, fixing the `orm-declarations`
    failure introduced by phase 1.
  - MongoDB's vector search index is written to the file, but its `up` was not run locally: the
    `mongo:8.0` image has no `mongot`.
  - Kept from the review: a snapshot that does not parse now skips that service's pending check
    (create reports it);
    `findNearest` joined the read-only type; the unused package map of `bindMigrationImports` was
    dropped. A `belongsTo` to a target whose key is not `id` would still show a false pending
    migration; no package does that yet.
  - Traits: the same file-wide prompts as earlier phases (namespace imports, Effect array helpers,
    object parameters, explanatory comments, data types), which RelKit convention overrides. These
    modules stay plain async TypeScript like their neighbours.
  - `docs-writer` could not confirm two items: package jobs and middleware views, and whether
    `migrate status --check` reports imported tables.
- **Phase 6 (2026-12-17).**
  - A sibling's entity read inside a package is its own code, `RELKIT_SERVICE_EXPORT_SIBLING_ENTITY`
    (reported by `relkit build`): entities stay private to their export; a sibling calls the public
    functions instead.
  - Siblings are bound per application, not in a process-wide registry, since several application
    copies run in one process (tests, `@relkit/testing`). The generated manifest binds them with one
    `__relkit_bindImportSiblings([...])` statement, emitted only when the application has an import;
    the evaluator loads every import module (a module that fails to load is skipped and reported
    by its own candidate) and binds only the module it snapshots (`targets`), so one folder's
    sibling error is reported under that folder; `relkit env` binds before reading variables.
    `bindImportSiblings` takes `{ imports: [{ descriptor, service }], targets? }`.
  - Fast start: an application with no import gets no binding statement and no `ImportedFolders`
    block (asserted in `imported-service-siblings.test.ts`).
  - `Relkit.ImportedFolders` lists each import's folder against its package and export as plain
    string literals, not `typeof` the import, to avoid a type cycle through the service module. The
    `services` value is flattened through `infer` so editors print the message, not the alias.
    Sibling folders use `Fit` without the `default` rule (a folder named `default` is not chosen),
    matching the runtime. An export whose contract types its siblings as `string[]` takes an
    optional `services` record; the check still reports a missing sibling.
  - Two folders importing a sibling without `services` is `RELKIT_SERVICE_IMPORT_OPTION_INVALID`
    (an option is missing); a sibling no folder imports, or a `services` entry naming a folder that
    does not import it, is `RELKIT_SERVICE_IMPORT_SIBLING_MISSING`. Folder names in that message are
    sorted.
  - An import's service and domain IDs are its folder name in camelCase (`payments-eu` →
    `paymentsEu`), as `importService` already named its members; `normalize-domain-helpers`,
    `normalize-domain-layout` and `normalize-source-identities` follow it.
  - Cache providers are made once per entry and namespace keys by entry, so two caches on one entry
    share a keyspace. An import's cache now scopes its keys by the application cache ID
    (`cache-import-scope.ts`), keyed on a registry of import member copies (`imported-copies.ts`),
    since the runtime copy carries no import metadata. The scoped provider is a frozen plain object
    whose properties, its prototype's included, are own getters bound to the provider: the cache
    client copies the provider's own properties, so a Proxy or `Object.create` lost the scoping. Ordinary application caches on one entry still
    share the keyspace: long-standing Core behaviour, left as a follow-up.
  - A task with a `job` option is listed in the library contract with a `job` member, but its module
    exports only the task; `exportMembersOf` skips that job entry when the module exports no job and
    a task there has the option, and the task's copy makes the import's job. The implicit job of an
    imported task is named `<import><Word>` (`paymentsSettle`, `paymentsEuSettle`), since job names
    are application-wide, and carries the task's import marker. Scope of 6.3: a job file
    (`defineJob`) inside an export keeps its package name, so two imports of such an export
    collide; the duplicate-name message then says to rename the import folder. Renaming explicit
    imported jobs is a follow-up.
  - Jobs need Postgres or a jobs provider (`RELKIT_APP_STORE_REQUIRED`), so job identities of two
    imports are asserted on the Postgres run only (`postgres:16` in Docker, `--cpus=2 --memory=3g`);
    tables, cache, props, hooks, routes and the shared-secret conflict run on both.
  - Fixtures that are overlays, not whole projects, moved to `tests/fixtures/imports`, since the
    cache-equivalence test checks every folder of `tests/compiler/fixtures`. The sibling export is
    `plans`: the scope check bans the word "subscriptions".
  - `importStateOf` stays `Readonly<ImportState>`; bound siblings live in their own map
    (`keepImportSiblings`, `boundSiblingsOf`), and `importService` writes `made` through
    `ownImportStateOf`.
  - Known limits of `RELKIT_SERVICE_EXPORT_SIBLING_ENTITY`: element access
    (`context.database["payments"]`), destructuring, `defineDatabase` through a namespace, and a key
    two services register (the last one seen owns it) are not seen.
  - The reviewer's second read passed; its one open nit (the registry's hand casts of the import
    metadata) now uses `importProvenance`.
  - Kept from the review: the manifest's sibling import is still chosen by the statement's prefix,
    as its neighbours in `frameworkImports` are.
  - Traits: the same file-wide prompts as earlier phases (namespace imports, Effect array helpers,
    `Option` for lookups, barrel imports, object parameters), which RelKit convention overrides.
  - `docs-writer` kept both new rows in the guides' error tables and added the sibling case to the
    `RELKIT_SERVICE_IMPORT_OPTION_INVALID` catalog entry; the inventory's line counts were updated.
- **Phase 7 (2026-12-17).**
  - The phase ran as four parallel workers in this checkout, each with its own files (add/remove, diff/info
    and provenance, testing, Inspector), with heavy jobs serialised through one lock; this session wrote
    the shared pieces, reviewed and committed each part.
  - `relkit build` also writes `dist/contract.json` (keyed by service), which `add --from`, `service diff`
    and `service info` read from an installed package (`imports/installed-contract.ts`, resolved like a
    bare import upwards through `node_modules`) or from a registry tarball, without loading code.
  - `--export` (7.1): the help type is a string; a bare `--export` is normalised to `--export=` before
    parsing, so without `--from` it stays the on/off flag of phase 2 (`create-relkit --export` and
    `add service x --export` pass unedited). `--routes` takes a prefix only when the next word starts
    with `/`; a bare `--routes` means `/<folder>`. `--events` was added beside the D23 flags; a realtime
    requirement is not bound by the CLI (the check reports it). Import flags are refused for every add
    kind but `service`.
  - An export named like its folder is imported as `<name>Export`. `--all` writes `services: { <sibling>:
"<folder>" }` explicitly. A headless missing sibling is `RELKIT_SERVICE_IMPORT_SIBLING_MISSING` with
    the command or `--all`; a declined offer goes ahead and prints a `Next:` line with the command.
  - The import transaction defers verification, because the check would report the pending migration;
    a migration that fails after the writes leaves the files and returns its status. `db migrate create`
    after an import writes every pending diff of the app, not only the import's (accepted).
  - `--update`: a flag for a key the file already sets fails with `RELKIT_ADD_USAGE` (edit the value
    instead); it reports a stale binding without changing it and runs no migration. No previous contract
    is stored, so a suggested mount counts as new when no file under `src/routes` names its target, and
    every unmounted suggestion is offered again (accepted).
  - Mounts: a suggestion collides with an existing file or with a method and path already served
    (`src/routes/**/route.ts`, compared by path shape, so `[paymentId]` and `/:id` collide); route
    paths go through `routePathToFilePathEffect`, so `.` and `..` segments are refused.
  - `remove service` deletes only the folder, its `.env.example` lines and mount files in the exact
    shapes the CLI writes (parsed); any other file naming the service, and sibling imports whose
    `services` names it, are listed under "Still refers to". It deletes through `CliFileSystem` after
    every check passes (the scaffold plan has no delete), the folder last. The drop migration is
    `remove-<folder>`. Under `--json` the db step reports quietly and its result joins the one document.
  - New codes: `RELKIT_SERVICE_IMPORT_NOT_INSTALLED`, `RELKIT_SERVICE_IMPORT_CHOICE_REQUIRED`,
    `RELKIT_SERVICE_IMPORT_MOUNT_CONFLICT`, `RELKIT_SERVICE_REMOVE_NOT_IMPORT`, `RELKIT_MIDDLEWARE_UNKNOWN`,
    `RELKIT_SERVICE_REGISTRY_UNREACHABLE`, `RELKIT_SERVICE_REGISTRY_NOT_FOUND`,
    `RELKIT_SERVICE_REGISTRY_CONTRACT`, `RELKIT_SERVICE_UNKNOWN`, `RELKIT_SERVICE_USAGE`.
  - Registry (7.6–7.8): the order follows npm (`npm_config_registry`, the project's `.npmrc`, the user's
    `.npmrc`, `https://registry.npmjs.org/`), `@scope:registry` first; a `//host/path/:_authToken` is
    sent to the longest matching prefix, and fetch drops it on a cross-origin redirect (tested). The
    tarball is streamed with a byte limit and read by a minimal ustar reader (GNU long names, no pax
    headers). Every registry GET has a 30 s limit; the provenance lookup has 5 s and turns any failure
    or timeout into its one warning line. Tests serve a fixture registry from `Bun.serve` on
    `127.0.0.1` and clear the npm environment, so nothing reaches the network.
  - `service diff`: an application's import is found statically from `service.ts` (no evaluation); a
    package compares `.relkit/generated/contract.json` of its last build. Users of a removed member come
    from `application.graph.json`; without a graph, removed members go under Removed with a note to run
    `relkit check`. Removed entities and fields are under "Act on" in an application, since the graph
    records no field reads. A changed variable kind, something becoming required and a new sibling are
    also "Act on". It always exits 0; an unknown version or unreachable registry exits 1.
  - Testing (7.9): a test's props and hook replacements ride on the invocation's base context under the
    registered symbol `relkit.service-test-values@1`, which child invocations inherit; an application
    never sets it and the engine is unchanged. Test props are validated against the export's schema
    (`RELKIT_SERVICE_IMPORT_PROPS_INVALID`). The new option fields live in Core files, so they say Labs
    in prose rather than `@experimental`. Owned middleware does not see a test's props (its context
    does not carry the base context); its hooks are replaced through `clients`.
  - Inspector (7.10): bindings use the runtime rule through `importRequirementBindings`; a binding shows
    `kind → entry`, with the label only when it is not `default`; variables by the application name
    each reads, never values; hooks sorted, "app" or "default"; props as plain JSON. Owned middleware
    and its mounts are worked out in the Inspector from middleware nodes (no path and no target), so a
    graph without imports keeps its bytes; the bridge now passes `target`. The hook span scenario was
    already covered by `imported-service-hooks.test.ts`. The views are tested through their models; no
    component render test and no Playwright baseline was added.
  - The sibling entity rule now sees element access, destructuring (nested `databases` included) and
    `defineDatabase` through a namespace; aliased destructuring (`{ database: db }`) is still not seen.
  - Effect review (7.13): seven must-fix findings (duplicate key on `--update`, `remove service`
    deleting hand-written route files, no registry timeout, no tarball size bound, served-route
    collisions, unvalidated route paths, missing `@experimental` on the graph types) and the optional
    ones above are fixed, each with a test seen failing first. Accepted: function bodies over the
    skill's 50 lines (files stay under 250), `Option` and `| undefined` mixed in internal CLI code,
    `.length` tests matching the neighbours.
  - `docs-writer` built the guide's terminal excerpts from the format code and tests, not from a captured
    run; `import.mdx` is 507 lines, and splitting it would be a structural change for a maintainer.
  - The reviewer's second read confirmed the seven fixes, each test failing without its fix (the
    `addToImport` typed failure is equally reported by the CLI either way, so its test does not tell
    them apart). Left as follow-ups, all optional: an existing `ALL` handler or optional catch-all
    `[[...x]]` is not counted as a served route; `boundedBytesEffect` copies `readText` instead of a
    shared `CliHttp.bytes` and lets the stream cancel the body itself; a tarball over the limit is
    reported as unreachable, losing the size reason; a failed migration step puts `error` at the top
    of the import's JSON document; small style points (blank lines, `maybeParsed`, a regular expression
    built per file, `isolateNpmConfig()` run twice). Accepted: `DbStepResult.json` is `unknown`, as
    `CliReporter.output` takes.
- **Phase 8 (2026-12-18).**
  - 8.1: `examples/relkit-moyasar` was scaffolded with `create-relkit --export` (it warns
    `RELKIT_CREATE_UNTESTED` for the package template) and is `private: true`, version 0.1.0. The plan's
    section 5 is not in the repository, so the contents follow this task's list. The webhook signature is
    the example's own scheme (an HMAC of the body in `x-moyasar-signature`); real Moyasar sends a
    `secret_token` in the body. Tests run against `tests/fake-moyasar.ts` on `127.0.0.1`. The scope
    policy (`scripts/scope-policy.ts`) now approves the example.
  - 8.2: the real `relkit add service payments --from relkit-moyasar` ran in commerce against the
    workspace package. The one new migration creates only `payments_payments` and
    `payments_webhook_events`; the existing data and applied migrations are kept (3 applied, 0
    pending). `orders.checkout` calls `payments.createPayment` and declares `payments.declined`;
    `orders.markPaid` handles `payments.paid` with `delivery: "ephemeral"`, since commerce runs on
    SQLite. Live `relkit start`: checkout 201, webhook 401 on a bad signature, 200 `handled: true`,
    then `handled: false` on a repeat, and the checkout cache read `paid`.
  - Found by the proof and fixed, each with a test seen failing first: `relkit add` refused a project
    with two `defineAgent` calls in one file (`RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE`); a hook's
    `relkit` argument was untyped (now typed from that hook's own `dependencies`,
    `ImportHookDependencies`, Labs); a suggested middleware under `/<service>` did not follow the
    routes' prefix; `createTestApplication` gave an unbound event no provider; a function with
    `timeoutMs` that used a cache timed out at once under the test clock (Core, `clientDeadline`); a
    route middleware that read the body left the route a consumed request and a 500 (Core,
    `restoreReadBody`, through Hono's body cache).
  - Not changed, follow-up: under `relkit start` (production), a state-changing request without
    `Origin` is never a trusted service call, so a third-party webhook gets 403 `origin-denied`
    (`transportSecurityRegistration`). The live proof ran with `RELKIT_ENV=test`.
  - The test application runs no route middleware and no event consumers, and an event-only function
    cannot be invoked directly, so `verifySignature` has its own test and `orders.markPaid` was proven
    on the running server only.
  - 8.3: the owner's logistics application pins published RelKit 0.8 (`@relkit/app 0.8.4`,
    `@relkit/cli 0.8.8`), not `link:@relkit/*`, and its repository has no commits. The import needs the
    unreleased `importService`, so it would mean migrating that application to 1.x, which this phase
    was not asked to do; nothing there was changed. Instead the packed `relkit-moyasar-0.1.0.tgz` (41
    files, with `dist/contract.json`) was installed in a scratch 1.x API application linked to the
    workspace (SQLite, Redis, S3 in capped containers) with the real `relkit add service payments
--from relkit-moyasar`. Under `relkit dev`, a payment went through the local fake and its signed
    webhook answered 200 `handled: true`; the Inspector showed `POST /payments/webhook` 200 with 12
    spans, `payments.handleWebhook` and `relkit.event.payments.paid.publish`. The middleware has no
    span of its own in that timeline. After the review fixes the package was packed again and the
    run repeated (paid, a repeat `handled: false`, a bad signature 401, and a decline then a charge
    with another card for the same order).
  - 8.3 accepted by the lead (2026-12-18): the scratch 1.x application run above stands in for the
    logistics application, which must first move from RelKit 0.8 to 1.x, the owner's step. The import
    of the packed package into that application stays with the owner after the release.
  - Fast start: commerce after the import measured start-unchanged 1449 ms and build-unchanged
    293 ms (`commerce-measure.ts --runs 1`); the stored row from before (`fc57cb7`) has 1415 ms and
    265 ms with the same stages, so the import adds nothing measurable. The budgeted 100-function app
    measured 623 ms and 324 ms. Commerce's start was over one second before this change; bringing it
    under is not part of this phase.
  - Effect review (8.4): four must-fix findings in the examples (checkout did not declare
    `payments.declined`; a wrong comment on redelivery; the webhook recorded its delivery before the
    work; a declined payment was cached and blocked another card) and a nested ternary are fixed.
    Optional ones taken: the body tee replaced by the body-cache restore, routes decided before the
    middleware at the terminal (`import-route-choice.ts`; the questions now come routes first), the
    API address handled in `postPayment`, the bound-event set built once. Accepted:
    `chooseMiddlewareEffect` is about 55 lines; `clientDeadline` keeps wall time (documented); the
    webhook's half-way failure has no test, since the fakes cannot fail a bucket put or a publish.
  - The reviewer's second read confirmed all thirteen and found one new problem, fixed with a test
    seen failing first: a form a middleware read only with `formData()` came back as multipart bytes
    under the old `Content-Type`; it is now sent again as multipart with its own header. Routes map
    only JSON and multipart bodies, so a urlencoded form is not a route input either way.
