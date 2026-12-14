# Tasks

> A box is checked only after the verification named in its task has run and passed. A test that is added is
> first seen to fail without the change. Keep implementation files at or under 250 lines.
>
> **Effect rules.** Every task that edits code follows the
> [use-effect skill](../../../.agents/skills/use-effect/SKILL.md): read its required references before the
> phase they govern, and check each Effect API used against the pinned version's source. Before a task's box
> is ticked, every TypeScript file it changed passes the traits check (`check_traits` of the traits server,
> against `.agents/traits`) in its final state. Each phase ends with a task for the `effect-reviewer` agent,
> which runs on Opus or Sonnet and is never the session that wrote the code. Public authoring APIs stay plain
> TypeScript without Effect imports.
>
> **Text.** Docs pages, diagnostics, CLI help and output, skill text and the upgrade guide are written with
> the `docs-writer` agent. Every new diagnostic gets its catalog entry and page in the task that adds it.
>
> **Skills.** The `relkit` skill is edited only in `.agents/skills/relkit` (`SKILL.md` and `references/`);
> `bun run scripts/sync-app-skill.ts` copies it into the five templates. Each phase's documentation task
> updates the reference files for what the phase added, so the skill never shows a form the branch does not
> have, and verifies `bun run scripts/sync-app-skill.ts --check` and `bun run scripts/agent-skills.ts`.
>
> **Compatibility.** Nothing is removed. Each task that adds a new form keeps the earlier form working and
> adds its deprecation code, its `relkit migrate` rule and its section of the upgrade guide in the same phase.
> A deprecated form is reported by `relkit check` and the editor, never by the running application.
>
> **Same IDs.** No task may change a stored ID, a route ID, a client path, a job's name or durable ID, an
> error's public code, or the entry a feature resolves to, of an application that is not edited. A `relkit migrate` rule follows the table of
> design D1: it keeps every ID that data or routing is keyed by, and changes the others in spelling only.
> Every phase ends with the same-ID check of design D18, in both of its modes once a migration rule exists.
>
> **Machine.** One building or testing job at a time, at most four workers, every heavy command with a
> timeout. Each task runs only the narrow check it names; the full gate runs once, in phase 9.
>
> **Order.** Phases run 1 to 9, and the tasks of a phase in their order. No task needs a later task, a
> commit, a push, GitHub or the owner, except the last two tasks of phase 9 (9.8 and 9.9), the only ones
> that wait for the owner's go-ahead. Work is on the branch `name-based-authoring` in the main checkout,
> without a worktree. Pushes, pull requests, merges and npm are the owner's. This change does not need `fast-start-and-build` to be merged;
> where that change's budgets exist on the branch, phase 9 judges against them.
>
> **No stop.** No task waits for the owner before 9.8. Where task 1.2 finds that the list form cannot keep
> both typing guarantees, the fallback of design D3 applies, the work goes on, and the owner judges the
> recorded result at the pull request.

## 1. Spike and decisions

- [x] 1.1 Confirm `.claude/agents/effect-reviewer.md` exists and that `AGENTS.md` names the traits and the reviewer under "Effect work"; if `fast-start-and-build` has not added them, add them as its design D17 describes. Verify the agent file's frontmatter (name, description, an Opus or Sonnet model) parses, and `bun test tests/phase0.test.ts`.
- [x] 1.2 In a scratch copy of the repository under the session's scratch directory (not a Git branch, so the branch is never switched), give the real `defineFunction` a `dependencies` type that is the union of the map form and the list form, with `context` following the form used (design D3), against a hand-written `Relkit.Names` registry for the commerce `orders` service. Verify with type tests on TypeScript 5.9 and the TypeScript 7 compiler: both forms compile; a wrong option value beside list dependencies is one error on that value; an editor asked for a property inside `dependencies` gets the kinds; a wrong name is one error on the string. Apply the rule of D3 and go on in every case: if only the map form loses the suggestions, record it and add the delta to `public-authoring`; if the list form cannot keep both guarantees either, apply the fallback of D3 (the list form keeps the one error on a wrong value and loses only what the types cannot give, recorded as a delta to `public-authoring`) and put the result in the phase report for the owner to judge at the pull request. Record the outcome under "Decided".
- [x] 1.3 In the same scratch copy, try on the real types: a whole-service entry inside and outside the service; `defineService` with name lists and no imports; `context.fail` returning `never`. Then try to write a dependency cycle with today's import form in a fixture and run it. Record each result in `evidence/spike.md`, and under "Decided" whether a cycle of earlier-form edges is possible today, which by design D11 decides whether such a cycle is a warning.
- [x] 1.4 Generate, by script, a `Relkit.Names` registry for the 100 and 500-function benchmark apps and convert every function's dependencies to lists in a copy. Measure `relkit check` time and peak memory and the reload p95 before and after, three runs each, one at a time. Record the numbers against the published budgets in `evidence/spike.md`. A budget the larger registry breaks is recorded with its cause and brought to the owner in the phase report.
- [x] 1.5 List, by script, every explicit `id` of a service-level descriptor in `examples/commerce`, the five templates, `tests/core-app`, the compiler fixtures and, if it is on the machine, the owner's linked application, sorted into: a word gives the same stored ID in the name form; a word would change it; it is one word already. List separately every service that is exported by name without member maps today, which would read as the name form, and every `defineGraphNode` and schedule ID, which the rule does not touch. Record the lists in `evidence/ids.md` without machine paths.
- [x] 1.6 For each descriptor kind, list everything that reads or is keyed by its stored ID (route IDs, OpenAPI operation IDs, access rules, traces, Inspector history, tool and agent references, the client contract, durable routing, stored data) with the file that reads it, in `evidence/ids.md`. Apply the rule of design D1: a kind of the table's first row with data or a public contract keyed by its ID moves to the second row. Record the final table under "Decided", and whether OpenAPI operation IDs follow function IDs.
- [x] 1.7 List every variable each provider adapter reads when an option is left out, and every place that lists the variables an application needs (the environment contract, `relkit docker`, deployment output, docs generators). In a fixture with `email: resend()` and `marketing: resend()`, confirm what each reads today. Record in `evidence/spike.md` what task 5.8 has to change in each place.
- [x] 1.8 Write the same-ID script of design D18, with its unedited and migrated modes, entry keys, the entry each feature resolves to, channel event keys and schedule IDs included, and record its output for `examples/commerce` and the five templates as they are now under `tests/fixtures`. Verify it is deterministic by running it twice; that the unedited mode fails when one function's `id` is changed in a copy; and that the migrated mode accepts `orders.create-order` becoming `orders.createOrder` for a function and rejects the same change for a cache.
- [x] 1.9 Read every caller of the service member key in `packages/relkit/src` and `packages/cli/src` (source IDs, the handle's server paths, service route maps, the Inspector's grouping) and list in `evidence/spike.md` what each needs when a service has lists (design D7).
- [x] 1.10 List, by script, every entry key of `database`, `cache`, `storage` and `providers`, every channel event key and every schedule ID in `examples/commerce`, the five templates, `tests/core-app` and the compiler fixtures, marking those that are not camelCase. For a channel event key, list everything that is keyed by it or carries it (the generated client registry and client contract, the frames a subscribed browser receives, replay, the Inspector) with the file that reads it; the migration keeps such a key and renames it only with `--accept-identity-change` (design D25). Record the lists in `evidence/ids.md`.
- [x] 1.11 List, for the same applications, the entry each feature resolves to and by which step of the selection rule (named, the only entry, the entry `default`), and everything that is keyed by a `providers` entry's key (stored profile names, job routing, `connection` values, variable listings) with the file that reads it. In a fixture, write commerce's `providers` in the category form with its keys kept and confirm every feature resolves to the same entry. Record in `evidence/spike.md` that the rule `provider-categories` keeps each entry's key (design D25).
- [x] 1.12 Record under "Decided" the confirmed decisions of the owner's revision 10, the owner's answers to the plan's O1 to O4 as design.md's "Open Questions" already records them, and the resolutions of design D1, D14, D15, D24 and D25 that the plan left to this phase. Verify `openspec validate name-based-authoring --strict`.
- [x] 1.13 The `effect-reviewer` agent passed what of this phase is kept on the branch (1.1 and 1.8); nothing from the scratch copy is kept but `evidence/spike.md` and the entries under "Decided".

## 2. Names, IDs and exports

- [x] 2.1 Export from `relkit/contracts` the two functions everything else uses: the word of a descriptor (its `id`, else its file name in camelCase) and its name (`<service>.<word>`, or the stored ID camel-cased per segment for a dotted ID). Verify with unit tests of the three scenarios of "A descriptor has one name", and that the browser client's paths for commerce are unchanged.
- [x] 2.2 Detect the name form of a service (`service.ts` exports it by name and it declares no member map) and, in such a service, make `id` optional on every kind, derive the stored ID as `<service>.<word>`, read an `id` without a dot as the word and a dotted `id` as written (design D1). Leave every other service's derivation untouched (`packages/cli/src/compiler/discovery/source-id.ts`). Verify with compiler tests for each scenario of the modified identity requirement and of "The earlier service form keeps its IDs": a function, a cache, an event, a bucket, a channel, a task and an error without `id` in a name-form service; `id: "rateLimits"` stores `orders.rateLimits`; a dotted `id` is kept; the same files in a service with member maps give today's IDs; then `bun run test:compiler`.
- [x] 2.3 Add `check` levels (`packages/relkit/src/app/define-app.types.ts` and the compiler's reporting): `deprecated`, `idFormat`, `nameCollision`, `unusedErrors`, `dependencyUnused`, `handleInHandler` and `handleOutsideStartup`, each `"off" | "warn" | "error"`, with the defaults of design D14; keep `unusedErrors: true` working as `"warn"` with `RELKIT_DEPRECATED_CHECK_BOOLEAN` and the migrate rule `check-levels`. Verify with type tests and compiler tests for each scenario of "Each check rule has one level", including a deprecated form inside `node_modules`.
- [x] 2.4 Add `RELKIT_ID_FORMAT` for an `id` with `-`, `_` or `.`, at the level of `check.idFormat`. Its text says whether the word gives the same stored ID, and where it does not, what is keyed by the old ID and that `relkit migrate --accept-identity-change` moves it. Add the migrate rule `id-word`, which follows the table of design D1: it removes an `id` the file's word already gives, writes the word where the stored ID stays the same or the kind is in the first row, and keeps and lists every dotted `id` of a kind in the second row, unless `--accept-identity-change` is given, in which case it writes the word and prints what is no longer reached. Stop `RELKIT_CONVENTION_ID_STYLE` reporting a one-word `id`. Catalog entry and page. Verify with compiler tests and rule tests for the four scenarios of "An `id` is one word".
- [x] 2.5 Accept a named export under the word for every kind, `orders` from `service.ts`, `routes` from `route.ts` and `env` from `src/platform/env.ts`; report a default-exported descriptor as `RELKIT_EXPORT_DEFAULT` and an export not named for its word as `RELKIT_EXPORT_NAME`, both at the level of `check.deprecated`; retire `RELKIT_CONVENTION_EXPORT`. `relkit.config.ts` and email and PDF templates keep their default export. Catalog entries and pages. Verify with compiler tests for each scenario of "Descriptors are named exports" and that, in a service with member maps, a named export and a default export of one file give the same stored ID as today.
- [x] 2.6 Add the migrate rule `named-exports`: it rewrites `export default` to `export const <word>`, rewrites every import of the descriptor in the application and its tests, and, where the export's name is not the word, writes the name as `id`. Verify with rule tests, and by migrating a copy of commerce and running the same-ID check on it: this rule alone changes no ID.
- [x] 2.7 Write `Relkit.Names` into `context-registry.d.ts` (`packages/cli/src/compiler/context-registry.ts`): one sorted interface per kind keyed by name, adding functions, tools, errors, constants and prompts, plus `PublicFunctions`; keep every ID-keyed interface. Verify with compiler tests on a fixture service: every kind is listed; a second check rewrites nothing; a deleted descriptor's name is gone.
- [x] 2.8 Add `RELKIT_NAME_COLLISION` at the level of `check.nameCollision`: both sources named, neither descriptor in `Relkit.Names`, both still reachable by ID. Catalog entry and page. Verify with compiler tests for two caches `orders.rate-limits` and `orders.rateLimits` at `"warn"` and at `"error"`.
- [x] 2.9 Add `RELKIT_CONVENTION_NAME`: a word that ends with its kind, with the suggested name in its text. Catalog entry and page. Verify with compiler tests: `order-created-event.event.ts` warns and suggests `orders.orderCreated`; `prices.cache.ts` does not; a database service named `database` does not.
- [x] 2.10 Let `defineService` accept name lists for functions, events, tasks and jobs, typed by `Relkit.Names`, with lists and maps in one call a type error, and carry list membership into the graph with the same public and internal marking as maps (design D7, task 1.9). Verify with type tests (no imports; a wrong name; a mixed call) and compiler tests (`RELKIT_DOMAIN_BOUNDARY` for another service's name; the graph of a list service equals the graph of the same service written with maps, apart from member keys).
- [x] 2.11 For a service with lists, key the handler context, the handle's server paths and the Inspector's grouping by name instead of member key. Verify with tests: `relkit.tasks.orders.exportOrders` works and the member-key path is a type error; the task's stored ID is unchanged; a map service keeps its member-key paths.
- [x] 2.12 Add the migrate rule `service-name-lists` with `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS`: it moves a service to the name form as a whole. It writes the member key as `id` and export name into every ID-less function whose key differs from its file name, converts the maps to lists, exports the service by name, applies `id-word` to the service's descriptors, lists in its preview every stored ID that changes in spelling, and rewrites the handle paths it can resolve, listing the rest. Verify with rule tests and the migrated mode of the same-ID check on the commerce copy.
- [x] 2.13 Change every `relkit add` scaffold that writes a descriptor to a named export without `id` and without its kind in the word, added to a list service by name and to a map service by key (`packages/cli/src/scaffolding`). Verify with the scaffold tests for each kind in both a list and a map service, and that no scaffold edits an existing descriptor's ID.
- [x] 2.14 Add `relkit rename <kind> <old> <new>`: a preview by default, `--write` through the transactional file edits, refusal of a taken name or another service's name, and `--accept-identity-change` for a task, job, event, event function, cache, bucket, channel or error, with the text of what is keyed by the ID (design D15). At this point it rewrites the file or `id`, the export, imports, and service lists and maps. Keep the reference finder in one module the editor plugin can share. Verify with CLI tests for each scenario of the two rename requirements and a failing edit that leaves the project unchanged.
- [x] 2.15 Add `RELKIT_IDENTITY_MOVED`: compare the durable descriptors with derived IDs against the last successful check on the machine, and warn when one is gone and one of the same kind and definition has a new ID. Catalog entry and page. Verify with tests: a cache file renamed by hand warns with both IDs and both fixes; a renamed file whose `id` is declared does not; a project with no earlier check reports nothing.
- [x] 2.16 Document names, one-word IDs, the name form of a service and what a migration keeps and moves, named exports, the conventions table, services as lists, `check` levels, the new diagnostics and `relkit rename`; start the upgrade guide for the release with the sections the five rules of this phase link; regenerate the CLI reference; add changesets for `relkit` and `@relkit/cli`. Update the `relkit` skill: `SKILL.md`, `references/domain-apis.md`, `references/config-environments.md` and `references/cli.md`, and sync the template copies. Verify `bun scripts/breaking-migrations.ts`, `bun scripts/generate.ts --cli-only --check`, `bun run test:docs`, the changelog check, `bun run scripts/sync-app-skill.ts --check` and `bun run scripts/agent-skills.ts`.
- [x] 2.17 Run the same-ID check: the unedited mode on copies of commerce and the five templates built with the branch, and the migrated mode on the migrated commerce copy. Both pass.
- [x] 2.18 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 3. Dependencies

- [x] 3.1 Give `defineFunction`, `defineTask` and `defineEventFunction` the list form of `dependencies` in their one signature, as task 1.2 proved, with the context nested by service and name, `context.database` for a declared default database, `context.databases.<name>` for another, and nothing ambient but `auth`, `env`, `log`, `trace`, `time`, `signal` and `invocation` (design D3). Verify with type tests: each kind of dependency; an undeclared path is an error; a wrong name is one error on the string; the map form compiles unchanged with its earlier context.
- [x] 3.2 Resolve list dependencies in the compiler and the engine: graph edges to the same nodes the map form produced, and clients bound through the path the map form uses, so a call keeps the caller's identity and trace. Verify with compiler tests comparing the edges of one fixture written both ways, and runtime tests of a call through `context.functions.billing.charge`, a cache read, an event publication, an email and a PDF.
- [x] 3.3 Support a service's name as an entry: the context type is every member the declaring descriptor may see, and the graph gets an edge to each (design D5). Verify with type tests (inside and outside the service; an undeclared service is an error; an internal member of another service is not on the context) and compiler tests for the two scenarios of the whole-service requirement.
- [x] 3.4 Add `RELKIT_DEPENDENCY_PRIVATE` (error) for a name its service does not list. Catalog entry and page. Verify with compiler tests for another service and for the same dependency inside the service.
- [x] 3.5 Add `RELKIT_DEPENDENCY_CYCLE` (error) over the function-call edges declared by name, a self entry and whole-service entries included, reported once with the path and, where a whole-service entry is on it, the advice to name the functions; treat a cycle of earlier-form edges as task 1.3 decided. Catalog entry and page. Verify with compiler tests for the four scenarios of "A dependency cycle fails the check" and that a return type does not lift it.
- [x] 3.6 Add `RELKIT_DEPENDENCY_UNUSED` at the level of `check.dependencyUnused`, from a reading of the handler's property paths; a whole-service entry counts as used when any member is. Catalog entry and page. Verify with compiler tests: an unused entry warns at the entry; a used one does not; `"off"` silences it.
- [x] 3.7 Add `RELKIT_HANDLE_IN_HANDLER` at the level of `check.handleInHandler` for `getRelkit()` inside a function, task or event-function handler. Catalog entry and page. Verify with compiler tests that middleware, raw routes, `server.onStart` and scripts are not reported by it.
- [x] 3.8 Report the map form as `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS` in `relkit check`, once per place, with the replacement and the guide link, at the level of `check.deprecated`; the running application prints nothing. Verify with compiler tests at `"warn"` and `"error"` and a runtime test that no warning is printed.
- [x] 3.9 Add the migrate rule `dependencies-by-name`: maps become lists, handler paths gain the service segment, `databases: ["database"]` is added where a handler uses `context.database`, and constants and prompts are declared where used; what it cannot resolve is listed. Extend `relkit rename` to list dependencies and handler paths. Verify with rule tests, and by migrating the commerce copy further: every earlier graph edge is present and the added ones are declared databases only.
- [x] 3.10 Let `invokeFunction` take the clients of a list-form function by kind, service and name (`clients: { cache: { orders: { prices: fake } } }`), keep the local keys for the map form, and make the rule `dependencies-by-name` rewrite the `clients` of the tests it can resolve, listing the rest (design D16, `packages/testing`). Verify with tests for the three scenarios of "Standalone invocation takes clients by name", the rule's tests on commerce's cache test, then `bun run --cwd packages/testing typecheck`.
- [x] 3.11 Document dependencies by name, whole-service entries, calling another service's function, cycles, the three other diagnostics and test clients by name; add the guide section and changesets. Update the skill's `references/domain-apis.md`, `references/data-apis.md` and `references/testing-apis.md` and sync the copies. Verify `bun scripts/breaking-migrations.ts`, `bun run test:docs`, the changelog check and `bun run scripts/sync-app-skill.ts --check`.
- [x] 3.12 Run the same-ID check in both modes. Both pass.
- [x] 3.13 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 4. Other references

- [x] 4.1 Accept names in `defineJob({ task })`, `defineTool({ target })`, `defineAgent({ tools })`, `rateLimit.store`, `http.transform` and `errors`, each as a union with its earlier form in the same option, typed by the kind it accepts (design D10). Verify with type tests per option: the right kind compiles; another kind is one error on the string; the earlier form compiles unchanged.
- [x] 4.2 Resolve those names in the compiler and the runtime to the nodes and behaviour the imports gave. Verify with tests: a job by name has the same durable routing; an agent by name has the same tools and approval rules; a tool by `target` name has its function's schemas; a named store counts in that cache; a store whose value is not a number is a type error.
- [x] 4.3 Let `defineEventFunction({ event })` accept the event's name, keep accepting the stored ID, and warn when the two differ. Verify with type and compiler tests for both spellings of one event.
- [x] 4.4 Add `context.fail(name, data): never` for functions, tasks and event functions that list errors by name: it accepts only the listed names, types `data` by the error's schema and throws the declared error, whose public code stays the stored ID (design D11). Report `new <error>(...)` and the `fail` helper as `RELKIT_DEPRECATED_ERROR_INSTANCES`, with the migrate rule `context-fail`. Verify with type tests (an unlisted name; wrong data; code after a call without `return` is unreachable), runtime tests (a route returns the mapped status and code; invalid data is reported as an invalid declared error and not exposed; the earlier forms still work) and rule tests.
- [x] 4.5 Add `defineRoutes(map)` exported as `routes`: a function's name, `{ target, …options }` or `{ handler, …options }` per method, `ALL` for a handler only, target and handler together a type error, `routes` beside a named method a compile error, `target` typed by `PublicFunctions`, and a raw route's `id` optional and derived from method and path (design D8). Verify with type tests, and compiler tests that a map compiles to the same route contracts as the same routes declared one by one.
- [x] 4.6 Add `dependencies` to `defineMiddleware(path, options)` and to a raw route's entry: the declared clients on the third argument of a middleware handler and the second of a raw handler, bound to the running application and calling as `system`; a raw handler without dependencies is typed with the request alone (design D9). Verify with type tests, runtime tests on Bun and Node (a middleware calls a function; a raw route triggers a job), a test with two applications in one process, and a compiler test of the new graph edges. The handler-only form and `getRelkit()` stay unchanged.
- [x] 4.7 Add `RELKIT_HANDLE_UNDECLARED` at the level of `check.handleOutsideStartup`, off by default, for `getRelkit()` in middleware or a raw route. Catalog entry and page. Verify with compiler tests at `"off"` and `"warn"`, and that `server.onStart` and scripts are never reported.
- [x] 4.8 Type a channel guard's context as `{ request, auth }`, add `dependencies` to `defineChannel` at the top level, and pass the declared clients to the guard, calling as `system`. Verify with type tests (no cast for `context.auth`), runtime tests (a guard that reads the database runs on subscribe and on every frame; a failing client call denies access), and a compiler test of the graph edge.
- [x] 4.9 Report `defineRoute` exports and `defineServiceRoutes` as `RELKIT_DEPRECATED_ROUTE_EXPORTS`, and an imported task, tool target, tool list or transform, `asTool` and the rate-limit reference object as `RELKIT_DEPRECATED_REFERENCE_IMPORTS`. Verify each with a compiler test of the report and that the form still works.
- [x] 4.10 Add the migrate rules `route-map` and `references-by-name`. `route-map` keeps an explicit raw-route `id` that differs from the derived one. Extend `relkit rename` to every reference added in this phase, route targets included. Verify with rule tests and by migrating the commerce copy further.
- [x] 4.11 Document the route map, target and handler, middleware and raw-route dependencies beside `getRelkit()`, channel dependencies with the note that a guard runs per frame, `context.fail`, and each reference by name; add the guide sections and changesets. Update the skill's `references/http-apis.md`, `references/realtime-apis.md`, `references/jobs-apis.md` and `references/agent-apis.md` and sync the copies. Verify `bun scripts/breaking-migrations.ts`, `bun run test:docs`, the changelog check and `bun run scripts/sync-app-skill.ts --check`.
- [x] 4.12 Run the same-ID check in both modes, the OpenAPI documents included. Both pass.
- [x] 4.13 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 5. Small APIs

- [x] 5.1 Add `http.override(map)`: the listed fields are mapped, every other field is inferred as without a `request`, and a key that is not an input field is a type error. `http.input` is unchanged. Verify with type tests and HTTP runtime tests on a write route (two fields from headers, the rest from the body) and a read route.
- [x] 5.2 Add `job` (`schedules`, `client`, `admission`, `connection`) to `defineTask`, configuring the task's implicit job with the name and durable ID that job has today; fail the check when a task has `job` and an explicit job is its designated default (design D12). Verify with compiler and runtime tests: a schedule on a task submits its implicit job; two job files for one task still work; the conflict names both sources.
- [x] 5.3 Default a job's `name` to its word under every rule of TJ-044, and report a declared `name` that differs from the word as `RELKIT_CONVENTION_NAME`. Verify with compiler tests for the two scenarios of "A job's name defaults to its word", that the browser client's job paths for commerce are unchanged, and that a differing name only warns.
- [x] 5.4 Add the migrate rule `task-job`, which folds a job file into its task only when the file's `name` and `id` equal the implicit job's, and otherwise leaves it and says why. Verify with rule tests for both cases and that schedule IDs and durable IDs are unchanged.
- [x] 5.5 Export `envVar` from `relkit/config`, report `env` as `RELKIT_DEPRECATED_ENV_BUILDER`, and add the migrate rule `env-var`, which also removes an `env as binding` alias. Verify with config tests that both builders resolve the same and the rule's tests.
- [x] 5.6 Nest caches, buckets, channels and agents by service and name on `RelkitHandle`, keep the ID-string keys typed `@deprecated`, report them in `relkit check` as `RELKIT_DEPRECATED_HANDLE_KEYS`, and add the migrate rule `handle-paths` (design D13). Verify with type and runtime tests: both forms reach the same client; an agent stored as `orders.order-support` is called as `relkit.agents.orders.orderSupport`; the rule's tests.
- [x] 5.7 Give provider adapters the entry's key: for an option left out, read `<KEY>_<VARIABLE>` and then `<VARIABLE>`; the entry `default` reads `<VARIABLE>` only; an option that names a variable wins; two entries of one adapter without options no longer fail the check (design D14). Apply it to every adapter task 1.7 listed. Verify with tests for the four scenarios of the modified "Provider entries read their own names" on each adapter, one package at a time.
- [x] 5.8 Make every listing of required variables that task 1.7 found name the prefixed variable and its fallback. Verify with the tests of each listing and `bun run test:docs`.
- [x] 5.9 Accept the categories `ai`, `jobs` and `email` under `providers`, each a map of entries typed by the adapters of its capability, with the entry's key as its stored profile name and its variable prefix (`packages/relkit/src/app`); make an adapter in the wrong category a type error and `RELKIT_PROVIDER_CATEGORY`; keep the flat map working, a key whose value is an adapter being a flat entry, and report it as `RELKIT_DEPRECATED_PROVIDER_MAP`; make the two forms in one object an error (design D24). Add the migrate rule `provider-categories`, which keeps each entry's key (design D25), and make every scaffold that writes a `providers` entry write the category form. Catalog entries and pages. Verify with type tests and config tests for the four scenarios of "Providers are grouped by category", that commerce's flat map normalizes to the same profiles as before, that commerce's `providers` written in the category form with its keys kept resolves every feature to the same entry as the flat map (moved here from task 1.11), the rule's tests, and the scaffold tests.
- [x] 5.10 Keep the selection rule and apply it to every category of `providers` (design D24): the entry `connection` names, else the entry `default` that can serve the feature, else the only one that can. Report the failure of a feature that has two or more and no `default` as `RELKIT_CONNECTION_REQUIRED`, with the names listed; if that failure has another code today, record it in `evidence/spike.md` and keep it findable in the catalog. Nothing is reported for a feature that uses `default`, and the job-service rule is unchanged. Catalog entry and page. Verify with compiler tests for the five scenarios of the modified "One selection rule" across `database`, `cache`, `storage` and a `providers` category, and that every feature of commerce resolves to the entry it used before.
- [x] 5.11 Add `fakes: "all"`, `replace` keyed by the configuration's keys, and `app.fakes.<key>.<entry>` to `createTestApplication` (`packages/testing`), with the category under `providers` that task 5.9 added (`app.fakes.providers.email.transactional`) and the flat path for an application that keeps the flat map; fail the start for an entry without a fake under `fakes: "all"`; report `resourceProviders: "fake"` and the capability-keyed `providers` option as `RELKIT_DEPRECATED_TEST_PROVIDERS`, with the migrate rule `test-fakes`. Verify with tests for each scenario of the `provider-bindings` delta, then `bun run --cwd packages/testing typecheck`.
- [x] 5.12 Add `connection` to `defineAgent` for its `providers.ai` entry, a bare entry name; beside it, make `model` an optional model name that replaces the one the entry binds, on the entry's provider, in the `@relkit/ai-sdk` and `@relkit/langchain` model profiles; keep a string `model` without `connection` working as the earlier selector and report it as `RELKIT_DEPRECATED_AGENT_MODEL`; leave a model object or factory of `@relkit/langchain` unchanged and unreported, with `connection` beside one a type error; `state` is unchanged. Add the migrate rule `agent-connection`, which writes `connection` for `model: "entry"` and `connection` with `model` for `model: "entry:name"` (design D24). Verify with type tests and agent runtime tests for the six scenarios of "An agent names its model entry with `connection`", and the rule's tests.
- [x] 5.13 Report with `RELKIT_ID_FORMAT`, at the level of `check.idFormat`, an entry key, a channel event key and a schedule ID that has `-`, `_` or `.`; each keeps working as written. The migration never rewrites an entry key or a schedule ID, and rewrites a channel event key to camelCase only with `--accept-identity-change`, in the channel and in every `trigger` and client call that names it (design D25). Verify with compiler tests for the scenarios of "Invented configuration keys are camelCase", "Channel event keys are camelCase" and "Schedule IDs are camelCase", a realtime test that a subscriber of `"status.changed"` still receives it, and the rule's tests with and without the flag.
- [x] 5.14 Document `http.override`, the task's `job` option, a job's default name, `envVar`, the handle's paths, the test options, prefixed provider variables, provider categories, `connection` and when it is required, an agent's `connection`, and camelCase keys; add the guide sections; add changesets for `relkit`, `@relkit/cli`, `@relkit/testing` and each integration touched. Update the skill's `references/http-apis.md`, `references/jobs-apis.md`, `references/config-environments.md`, `references/agent-apis.md`, `references/realtime-apis.md` and `references/testing-apis.md` and sync the copies. Verify `bun scripts/breaking-migrations.ts`, `bun run test:docs`, the changelog check and `bun run scripts/sync-app-skill.ts --check`.
- [x] 5.15 Run the same-ID check in both modes, job names, durable IDs and the entry every feature resolves to included. Both pass.
- [x] 5.16 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 6. Editor

- [x] 6.1 Generalise the plugin's definition override from template names to every string whose contextual type comes from `Relkit.Names` (`packages/cli/src/editor.ts`). Verify with editor tests: a dependency name, a route target, a job's task, a tool's target, an agent's tool and an error name each open the defining file (`bun run test:editor`).
- [x] 6.2 Add rename to the plugin, using the reference finder of `relkit rename`: a name renames its file or `id`, its export and every reference; a durable kind is refused with the command and flag to use. Verify with editor tests for a function and for a task.
- [x] 6.3 Add reference edits to a descriptor file rename, when the file name decides the word. Verify with an editor test that renames `get-order.function.ts` and finds the export and every reference updated.
- [x] 6.4 Show each deprecated form in the editor at its place, with its replacement, and add the note on an unknown name when a descriptor file is newer than the generated registry. Verify with editor tests for a default-exported descriptor, a map dependency and a new file, and with a test that `tsc` alone reports an unknown name without the plugin.
- [x] 6.5 Document the editor support on the editor page, and in the skill's `SKILL.md` where it tells an agent how to rename. Verify `bun run test:docs` and `bun run scripts/sync-app-skill.ts --check`.
- [x] 6.6 Run the same-ID check in both modes. Both pass.
- [x] 6.7 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 7. Export map

- [x] 7.1 List every export path of `packages/relkit/package.json` with its importers in generated code, RelKit packages, integrations, templates and docs, by script, into `evidence/exports.md`. Verify the script against three paths checked by hand.
- [x] 7.2 Add `relkit/agents/adapter`, re-exporting what the per-file `relkit/agents/*` paths export that only the agent integrations import; make those paths re-export from it with `@deprecated`; report an application's import of one as `RELKIT_DEPRECATED_AGENT_SUBPATHS`. Verify with the export tests (`tests/exports`), that no path has an `internal` segment, and that every old path still resolves to the same values.
- [x] 7.3 Move the LangChain and AI SDK integrations to `relkit/agents/adapter` and add the migrate rule `agents-adapter-import`. Verify each integration's typecheck and tests, one at a time, and the rule's tests.
- [x] 7.4 Mark as deprecated, in the export notes and the upgrade guide, each path task 7.1 found with no importer; remove none. Add changesets for `relkit` and the two integrations. Verify `bun run check` (boundaries and maturity), `bun run test:docs` and the changelog check.
- [x] 7.5 Run the same-ID check in both modes. Both pass.
- [x] 7.6 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 8. Samples and text

- [x] 8.1 Run `relkit migrate --write` on `examples/commerce`, fix by hand what it lists, and set `check: { deprecated: "error", idFormat: "warn" }`: commerce keeps the dotted IDs its data is keyed by, its entry keys, and its channel event key `"status.changed"`. Its `providers` are in the category form. Its data and applied migration history are untouched, and `relkit migrate` is run on it without `--accept-identity-change`. Verify `relkit check` on it passes, the migrated mode of the same-ID check passes, and `bun run test:examples`.
- [x] 8.2 Migrate the five templates under `templates/default/v1`. A project created from a template is new and has no data, so here `relkit migrate --write --accept-identity-change` moves every dotted `id` to its word, and each template sets `check.deprecated` to `"error"` with no `idFormat`, so a new project fails on an older form. Record the IDs that changed in `evidence/report.md` and in the changelog. Verify the migrated mode of the same-ID check for each template apart from those recorded IDs, and the generator's template tests for all five.
- [x] 8.3 Move the core application under `tests/core-app` and the fixtures that are meant to show current authoring to the new forms; keep one fixture per deprecated form, named for it, so each earlier form stays tested. Verify `bun run test:compiler` and `bun run test:types`.
- [x] 8.4 Sweep the skills. Read `.agents/skills/relkit/SKILL.md` and all thirteen files under `references/` end to end and move every example and rule the earlier phases did not reach to the new forms: named exports, names for references, no import of another descriptor, `context.fail`, `defineRoutes`, `check` levels, provider categories, `connection`. Then search every other skill under `.agents/skills` (`relkit-docs`, `relkit-deploy` and `use-effect` first) and every trait under `.agents/traits` for each deprecated form and fix what describes RelKit authoring; third-party skills such as `vitest` are left alone. Rewrite the import rules and examples in `AGENTS.md`. Sync the template copies. Verify `bun run scripts/sync-app-skill.ts --check`, `bun run scripts/agent-skills.ts`, `bun x prettier --check AGENTS.md`, and a search of `.agents/skills/relkit` and its five copies for each deprecated form that finds none.
- [x] 8.5 Move every docs page that shows a descriptor to the new forms, finish the upgrade guide with one section per rule in the order a developer meets them, and regenerate the API, CLI and Inspector references. Verify `bun run generate:check`, `bun scripts/breaking-migrations.ts` and `bun run test:docs`, and search the docs for each deprecated form: it appears only in the upgrade guide.
- [x] 8.6 Confirm every package this change touched has a changeset and that the changelog names each deprecation with its code and rule, and the one-word `id` on a named export of design D1. Verify the changelog check of `bun run check`.
- [x] 8.7 Run the same-ID check: the unedited mode on the copies, the migrated mode on commerce and the templates. Both pass, apart from the template IDs task 8.2 recorded.
- [x] 8.8 The `effect-reviewer` agent passed the diff of this phase; its findings are fixed and it has read the new diff.

## 9. Gate

- [x] 9.1 Verify `openspec validate name-based-authoring --strict` and `bun run progress:check`.
- [x] 9.2 Read `openspec/specs/cli-scaffolding`, `public-authoring` and the open changes, `add-payload-content-service` in particular. If it was archived first, apply this change's scaffold forms to its `content` scaffold and check its statement about the function context still holds; if it is still open, tell its owner what it has to adopt. Verify `openspec validate name-based-authoring --strict` and that no requirement is modified by both changes with different text.
- [x] 9.3 Verify compatibility on applications that were not edited: export commerce and the five templates as they were at the start of this change (`git archive` of the branch point) into a scratch directory, without checking anything out, link them to the branch's packages, and run `relkit check`, the type-check and the tests of each. All pass with warnings only, the running applications print no deprecation, and the same-ID check shows no difference. Record the warning counts per code in `evidence/report.md`.
- [x] 9.4 Run, one at a time: `bun run check`, `bun run typecheck`, `bun run konsistent -- validate`, `bun run test:types`, `bun run test:packages`, `bun run test:compiler`, `bun run test:editor`, `bun run test:generator`, `bun run test:examples` and `bun run test:docs`. All pass.
- [x] 9.5 Create one project from a packed build outside the repository with the `api` template. Add a function, an event, a cache and a task with a schedule using the CLI; rename the function with `relkit rename function`; start it, call the route, and build it. Then create a second project from the last published version, upgrade it to the packed build without edits, and confirm it checks, starts and serves with the same IDs; run `relkit migrate --write` on it and confirm the same. Record the commands and results in `evidence/report.md`.
- [x] 9.6 Run the traits check on every TypeScript file this change added or edited, in its final state, and have the `effect-reviewer` agent pass the whole diff of the branch against `main`.
- [x] 9.7 Run `bun run prepush`. It passes.
- [x] 9.8 With the owner's go-ahead, commit the work on `name-based-authoring`, then run `bun scripts/ci-local.ts --full` on that commit. It passes, or each job that differs from GitHub because of the local architecture is named in the report.
- [x] 9.9 With the owner's go-ahead, push the branch and open the pull request. Its CI is green, the development-loop benchmark included: reload p95 and check memory meet the published budgets, and, where the branch has them, the start and build budgets of `fast-start-and-build` are met. A missed row is recorded in `evidence/report.md` and brought to the owner.

## Workflow follow-up

- After the pull request is merged: sync this change's delta specifications into `openspec/specs` and verify `openspec validate --specs --strict`.
- Archive the change.

## Decided

Each entry names its task and date.

- **1.1, 2026-12-13.** `fast-start-and-build` had not added them, so `AGENTS.md` gained its D17 lines under
  "Effect work" (traits check before a box is ticked; the `effect-reviewer` agent ends each phase; the
  nearest `AGENTS.md` wins, then the skill). Creating `.claude/agents/effect-reviewer.md` was refused by the
  session's folder guard (a session that shares the checkout may not write `.claude/`). The file was written
  out in full, with frontmatter that parses (`name: effect-reviewer`, `model: opus`, read-only tools), and
  handed to the owner to put in place; until then the reviewer runs as a general agent on Opus or Sonnet
  with that file's instructions, as task 1.13 did.
- **1.2, 2026-12-13.** The union of the map form and the list form, with `context` following the form,
  keeps both guarantees of `public-authoring` for the list form on TypeScript 5.9 and TypeScript 7: a wrong
  option value beside list dependencies is one error on that value, the kinds are suggested inside
  `dependencies`, and a wrong name is one error on the string. D3's fallback is not needed. Two things
  change: in the earlier map form, a descriptor of the wrong kind inside a kind's map is still one error but
  now on the kind's key (recorded as a scenario in the `public-authoring` delta), and the wrong-name error's
  text says `'never'` instead of naming the valid names, which phase 3 fixes. The working technique: infer
  against a loose list type, check the names in a separate parameter so the error sits on the string, let a
  wrong name widen its kind to the whole registry so the handler is not reported again, and read a declared
  list without intersecting it with the strict type (`evidence/spike.md`).
- **1.3, 2026-12-13.** A dependency cycle cannot be written with today's import form: the cycle fixture and a
  self-reference both fail at load with a `ReferenceError` (an import read before its module finished
  evaluating). So no working application has a cycle of earlier-form edges, and by D11
  `RELKIT_DEPENDENCY_CYCLE` is always an error; there is no warning case. A bare `context.fail(...)`
  statement does not narrow the handler's return type (TypeScript requires an explicit type on the
  `context` binding for an assertion-like call); `return context.fail(...)` does, so examples and docs write it that way.
- **1.4, 2026-12-13.** For the owner: the list form, as the spike typed it, breaks the 500-function reload
  budget (p95 2317 ms against 2000 ms; 1905 ms before). Every other budget is met. The cost is in the list
  form's typing (about 720 MiB and 2.5 s more `tsc` at 500 functions than the same dependencies as maps),
  not in the registry (which costs nothing by itself) nor in the mapped client type. Phase 3 profiles the
  list path with `tsc --generateTrace` and holds it to the budgets before the list form ships; the
  work goes on meanwhile, as the rule of D3 says.
- **1.5, 2026-12-13.** A `defineAgent` that its file does not export (commerce's `inventory-specialist`
  subagent) is local to that agent, like a `defineGraphNode`, and phase 2 leaves it out of the name rule. No
  service in the samples, the fixtures or the owner's application is exported by name without member maps,
  so none reads as the name form today.
- **1.6, 2026-12-13.** D1's table stands as written: no kind of the first row has data or a public contract
  keyed by its stored ID. OpenAPI operation IDs do not follow function IDs; they are the route ID. Two IDs
  are derived from a function's ID and keyed by data of the second row: the default tool ID of `fn.asTool`
  (`<function>.tool`) and the default graph node ID of `fn.asGraphNode` (the function's ID). The migration
  writes each explicitly before it moves the function's ID, so the tool's recorded calls and the graph
  node keep their IDs.
- **1.7, 2026-12-13.** Two `resend()` entries without options fail with `RELKIT_APP_ENTRY_NAME_CONFLICT`
  today; one `marketing: resend()` reads `RESEND_API_KEY`. Task 5.8 changes the places listed in
  `evidence/spike.md`.
- **1.8, 2026-12-13.** The same-ID check is `scripts/same-ids.ts` (`snapshot` and `compare`, with
  `--migrated`; exit 0 same, 1 different, 2 unusable input), with `scripts/same-ids-snapshot.ts` and
  `scripts/same-ids.schemas.ts`. It decodes `relkit check`'s generated graph, OpenAPI document and client
  contract. In the migrated mode an ID of D1's first row may move to its camelCase spelling, wherever it
  appears, one ID at a time and only in that direction; an agent's generated invoke function counts as
  the agent's (second row), and nothing else may change. Its output for commerce and the five templates is under
  `tests/fixtures/same-ids`. The traits server could not run its check: `traits.ts` called
  `Config.redacted`, which Effect 4.2.1 names `Config.Redacted`; the call was corrected, but the running
  server keeps the old configuration until it is restarted, and the session has no API key to start
  another. The three files were reviewed against every trait by the reviewer of task 1.13 instead; the
  traits check runs on them in task 9.6.
- **1.10, 2026-12-13.** The only key in the samples and fixtures that is not camelCase is commerce's
  channel event key `"status.changed"`; the migration keeps it (D25).
- **1.11, 2026-12-13.** Every feature of commerce resolves to the same entry when its `providers` are written
  in the category form with their keys kept, worked out by the selection rule from the table in
  `evidence/spike.md`. The category form does not exist until task 5.9, so the runnable check moved into
  task 5.9's verification. The rule `provider-categories` keeps each entry's key (D25).
- **1.12, 2026-12-13.** Confirmed from the owner's revision 10 (13 December 2026), as design.md records it:
  the stored ID is the name, applied per service through the name form so that no application that was
  not edited moves (D1); one call signature with a union of the two dependency forms (D3); services as
  lists (D7); `context.fail` and cycles as errors (D11); nothing is removed, and each earlier form keeps
  working with its deprecation code and migrate rule. The owner's answers: O1, one selection rule for
  every kind, today's (`connection`, else `default`, else the only entry); O2, entry names stay unique
  across jobs and Postgres entries, and a job without `connection` beside one job service and one Postgres
  entry goes to the job service; O3, `defineAgent` keeps `state` and `defineGraph` keeps `connection` for
  its store; O4, `cache` stays singular. Resolutions this phase settled: D1, the table unchanged, with the
  derived tool and graph node IDs written explicitly (task 1.6); D14, check levels as designed, and an entry
  of `providers` reads `<KEY>_<VARIABLE>` then `<VARIABLE>`, which replaces the two-entries failure that
  task 1.7 confirmed; D15, a rename of a second-row kind refuses without `--accept-identity-change` and
  prints the readers that task 1.6 listed; D24, the default pick is today's rule and is not deprecated;
  D25, entry keys, schedule IDs and channel event keys are kept and listed, and only `"status.changed"` is
  affected in the samples (task 1.10).
- **1.13, 2026-12-13.** The reviewer (a general agent on Opus with the `effect-reviewer` instructions)
  read the `AGENTS.md` lines, `traits.ts` and the same-ID check. Its first pass found that a malformed
  snapshot passed, that an unreadable file exited 1 like a difference, that client names were not
  compared, and that the migrated mode accepted either direction and an agent's invoke function; all
  were fixed and re-verified, with its style findings. Kept on purpose: the snapshot's derived types sit
  in `scripts/same-ids.schemas.ts` rather than a separate `.types.ts`, since three script files gain
  nothing from a fourth; and `AGENTS.md` names `.claude/agents/effect-reviewer.md`, which the owner
  places (1.1). Its second pass found nothing in behaviour.
- **2.2, 2026-12-13.** The name form covers functions, constants, prompts, tasks, events, buckets,
  caches, tools, agents, channels, errors, middleware, transforms, emails and PDFs. Jobs keep
  `id ?? name`, because a job's `name` is already its word and its runtime ID; routes keep method and
  path. `id` is optional in every runtime factory: an ID-less descriptor gets an unbound runtime ID
  that the generated manifest binds, as functions already did, so the runtime reads bound identities
  where it read `descriptor.id` (channels, event matching, job selection, emails and PDFs). A one-word
  `id` is kept as written after the service (`rate-limits` stores `orders.rate-limits`, which
  `RELKIT_ID_FORMAT` reports); binding accepts it when the stored ID ends with `.<id>`. References to
  a one-word `id` are rewritten by descriptor object, then by kind, because the same word can exist in
  two services. Outside the name form, an ID-less cache, bucket, channel, event, task, email or PDF is
  `RELKIT_ID_INFERENCE_AMBIGUOUS`, as the factory required the `id` before. An error declared inside
  another descriptor's file still needs its `id` in either form.
- **2.3, 2026-12-13.** `check` is read as a level per rule in `relkit.config.ts`; levels change only
  how findings are reported, except `unusedErrors`, whose `off` also skips the rule's work. The codes
  of `dependencyUnused`, `handleInHandler` and `handleOutsideStartup` are mapped when their checks
  exist (phase 3); until then those levels have nothing to report. The boolean deprecation is located
  at the setting in `relkit.config.ts` and follows `check.deprecated` like every other deprecation.
- **2.4, 2026-12-13.** `RELKIT_ID_FORMAT` is reported only in a name-form service. In a service with
  member maps a word is stored as written (`id: "review"` stays `review`), so the finding's advice
  would move the ID; such a service is reported as a whole by `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS`
  (2.12), whose migration applies `id-word`. `id-word` likewise edits only name-form services, and
  leaves jobs alone (2.2). `RELKIT_CONVENTION_ID_STYLE` now accepts camelCase words and dotted IDs of
  them, so it no longer reports a one-word `id` or a name-form stored ID. `relkit migrate` takes
  `--accept-identity-change`.
- **2.5, 2026-12-13.** A route file's `defineServiceRoutes` map is read from `export const routes` or,
  as before, from the default export; discovery, the source rules, the generated module contract and
  the check probes treat both containers alike, and the manifest reads `module.routes.<METHOD>`.
  `RELKIT_EXPORT_DEFAULT` and `RELKIT_EXPORT_NAME` replace `RELKIT_CONVENTION_EXPORT`, which keeps
  its catalog entry as retired. The word of an ID-less descriptor is its file stem in camelCase; a
  service's word is its folder. `relkit.config.ts` and the route file are not reported, and email and
  PDF templates are `.tsx` modules, not descriptors. Tests that assert no diagnostics on fixtures
  with default exports now ignore the two export codes, which `named-exports` (2.6) clears.
- **2.6, 2026-12-13.** `named-exports` keeps each local name: an import becomes `{ word }` or
  `{ word as local }`, so no other line of an importer changes. The `id` it writes is the ID the
  compiler derives before the change, and only where its derivation after the change differs; it
  asks the compiler (`encodeSourceId`) rather than re-deriving. In a service with member maps the
  ID follows the export's binding, so the binding already is the word and the rule changes nothing
  there. Where the word is taken by an import, that import is aliased (`exportOrders as
exportOrdersTask`, by the imported file's kind, else `Import`); `env.ts`'s `env` helper becomes
  `env as envVar`, the name task 5.5 gives it. A word taken by any other local, and a
  default-exported service without member maps whose folder holds descriptors that the name form
  would re-derive, are listed and left. Factories from `@relkit/*` packages, `x.asTool(…)`,
  `defineGraph` and `defineDatabase` count as descriptors. Migrating a copy of commerce changed 74
  files with this rule alone; `relkit check` then passes with no export warning, and the same-ID
  check in unedited mode finds no difference.
- **2.6, 2026-12-13.** Fixed while verifying 2.6: the compiler took every named service as the name
  form, because the evaluated service spreads its members onto itself and has no `functions`
  record. It now reads member maps from the service's source facts (`normalize-name-form.ts`), with
  a regression test. Phase 1's harness built services with a `functions` record and so hid it.
- **2.7, 2026-12-13.** `Relkit.Names` (`context-registry-names.ts`) has one interface per kind that a
  name can refer to: agents, buckets, caches, channels, constants, emails, errors, events, functions,
  jobs, middleware, PDFs, prompts, services, tasks, tools and transforms, plus `PublicFunctions`. A
  name is the stored ID with each segment in camelCase (`orders.create-order` is
  `orders.createOrder`), so a service with member maps gets names too. `PublicFunctions` holds the
  functions normalization marks `exposure: "public"`. Two IDs of one kind with one name get no entry
  already here; 2.8 reports them. relkit declares the interfaces empty, so they can be referred to
  before a first check. The ID-keyed interfaces are unchanged. Three type tests that expected an
  event, bucket or cache without `id` to be a type error were stale since 2.2 and now assert that it
  compiles.
- **2.8, 2026-12-13.** `RELKIT_NAME_COLLISION` is reported by `relkit check` (`name-checks.ts`), not
  by normalization, from the same name table that writes `Relkit.Names`, so the warning and the
  missing entry always agree. Each colliding descriptor gets its own warning, at its own file, naming
  the other's ID and file. The three phase 3 codes were named in doc comments on the `check` config
  type; the error page generator requires a catalog entry for every code in the source, so the
  comments no longer name the codes. Phase 3 adds them back with their entries.
- **2.9, 2026-12-13.** `RELKIT_CONVENTION_NAME` checks that a word does not end with its kind, by kind
  (`Event`, `Cache`, `Error`, `Service`…), and only when the word is longer than the kind, so a cache
  named `cache` is not told to be empty. A database service is a `service`, so `database` passes.
  The suggestion does not name `relkit rename`, which 2.14 adds. The job check of D21 is in the
  same code: a job whose `name` is not the word of its stored ID warns. Since a job's ID defaults to
  its `name`, this fires only for a job with an explicit `id`.
- **2.10, 2026-12-13.** A list service stores its lists as frozen arrays under `functions`, `events`,
  `tasks` and `jobs` (reserved member names, so no member can clash) and spreads no members. An
  array is now a list, so `events: []` is an empty list rather than an error; the runtime test that
  expected the error now uses a string. Names are checked at run time only for shape (`service.word`);
  that they exist and belong to the service is the compiler's job. In the compiler,
  `normalize-service-lists.ts` resolves each listed name to the descriptor whose stored ID gives it
  and yields the entry a map would, keyed by the word; `serviceEntries` and `collectPublicMembers`
  read those entries, so graph nodes, edges and public marking need no list-specific code. Another
  service's name is `RELKIT_DOMAIN_BOUNDARY` (a map member in another service stays
  `RELKIT_DOMAIN_INVALID`); an unknown name is `RELKIT_MISSING_TARGET`. The list overload is typed by
  `Relkit.Names` and accepts any string while the registry is empty, so a new project type-checks
  before its first check. The type fixture is `tests/types/registry-names`, added to
  `scripts/test-types.ts`.
- **2.11, 2026-12-13.** The handle resolves a list service's names against descriptors keyed by stored
  ID, passed as `named` (functions, tasks and jobs from the runtime manifest). The manifest gains an
  `events` map only when a list service names events, so manifests of map-only applications and their
  goldens are unchanged. Paths are keyed by the word of each name, which is also the word of the
  stored ID, so the task's stored ID is untouched. The list overload captures the literal names, and
  `ListServiceDescriptor` records the listed descriptors by word, so `relkit.tasks.orders.exportOrders`
  is typed and a member-key path is a type error. Nothing in the handler context reads service
  members today, so the handle is the only place keyed by member key; the Inspector's grouping reads
  the graph's `member`, which for a list is the word, so it needs no change.
- **2.12, 2026-12-13.** `service-name-lists` runs before `id-word` and `named-exports`, which read the
  original sources; both ask the rule's plan (`nameFormOrListedServiceFor`, and the ids it writes)
  so a converted service's descriptors get the name-form treatment in the same run. A function keyed
  apart from its file gets its key as `id`, and `named-exports` then renames its export to the key;
  an ID-less durable member (event, cache…) gets its current stored ID as `id`, which `id-word`
  then keeps and lists. A service stays a map service, with a finding naming the file, when
  `defineServiceRoutes` is built from it or any file reads one of its members (`orders.createOrder`
  as a route target): a list service exposes no members, and the name-form route targets that
  replace those reads come with `route-map` (4.10). In commerce today that leaves only `receipts`
  convertible; the migrated-mode same-ID check on the migrated copy reports "Same IDs". Handle paths
  `<map>.<service>.<key>` are rewritten where the key differs from the word; computed paths are
  listed. `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS` is reported by `relkit check` for each map service.
  Commerce's job `orders.cleanup` named `cleanupOrders` now gets 2.9's `RELKIT_CONVENTION_NAME`; the
  job's `name` was left as it is, since renaming it is not this rule's job.
- **2.13, 2026-12-13.** Scaffolds write a named export under the word, the kind dropped from the end
  of the name, and `relkit add service` creates a list service (`export const billing =
defineService({})`); a member is added to a list service by name and to a map service by key.
  Where the word is already imported in a map service (a function and a task named `work`), the new
  member is imported and keyed under the word plus its kind (`workTask`), because member keys are
  unique in a service; the same aliasing applies inside a job, tool, function or agent file whose
  target shares its word. `id` is written only where the form needs one: in a map service for the
  kinds it cannot derive (event, task, job, cache, bucket, channel, email, PDF, error, constants,
  prompt; a function is keyed by its member); always for an error (its options type requires
  `id`), an event function (`defineEventFunction` reads it at runtime) and a job (D1 leaves jobs
  out of the name form, and a job without `id` takes its `name`), the job as its full stored ID.
  A job's `name` is its word and unique across the application (TJ-044, D21), so the job scaffold
  refuses a taken name and the full bundle's job is `<service> example`. The graph keys every node
  kind but tasks and jobs by its bare ID, so in a service one word names one task, one job and one
  other descriptor; the scaffold refuses a taken word, the full bundle uses one word per kind
  (`example`, `exampleCompleted`, `exampleFailed`, `runExample`…), and the test cases name tools by
  their action. A route reaches a function through its service by member key only, and route maps
  by name come with `defineRoutes` (4.x), so a service route into a list service is refused and the
  full bundle of a new service notes the route instead of writing it. Middleware, transforms, the
  database and auth services and service routes (`routes`) are named exports too. Two runtime gaps
  surfaced and were fixed: the graph check wanted a service's member names unique across all kinds,
  now per kind as a list service allows; and the registry read a published event's static `ref.id`,
  which an ID-less event lacks, now its bound identity. The starters keep their default exports until
  8.2, so the generator tests ignore `RELKIT_EXPORT_DEFAULT` on files the starter shipped. A word TypeScript
  reserves (`export`, `delete`) cannot be an export, so the scaffold refuses it and asks for another
  word.
- **2.14, 2026-12-13.** `relkit rename` lives in `packages/cli/src/rename`: `planRename(sources,
request)` takes the authored sources as a map and returns every edit, so the editor plugin (7.x)
  calls the same function on its open files; the command only reads the files and applies the plan.
  The kind names one of the descriptor kinds with a file suffix (an event function is a function
  file that calls `defineEventFunction`). The name is `<service>.<word>`, the service from the
  folder; a descriptor without `id` moves to the file of the new word, one with `id` keeps its file
  and has the last segment of its `id` rewritten in the same spelling (kebab or camel), and a job's
  `name` follows its word. The rename edits the export, imports of the file (module path and bound
  name; an alias keeps its local name), `<service>.<word>` entries in member lists, an event's
  `event` field and `<map>.<service>.<word>` handle paths; references by other spellings come with the
  finder in 7.x. `--write` publishes through the code-migration record, which can now remove a file
  (`after` absent), so a failing edit restores every file; it reuses the migration's dirty-file guard
  and its failure report. Without `--accept-identity-change` a write of a task, job, event, event
  function, cache, bucket, channel or error stops with `RELKIT_RENAME_IDENTITY` and the sentence of
  what is keyed by the ID; the preview prints the same sentence. New codes `RELKIT_RENAME_*` are draft
  text for the docs review in 2.16.
- **2.15, 2026-12-13.** The check keeps its own record in `.relkit/state/identities.json`
  (ignored by Git like the rest of `.relkit`): kind, derived ID and definition of each task, job,
  event, event function (`trigger`), cache, bucket, channel and error whose evaluated `id` is unbound.
  The definition is the evaluated metadata without `id`, `name` and `ref`, so a file renamed by hand
  matches its old self while an edited one does not. Each check whose normalization succeeds compares
  with the record and then replaces it, so "the last successful check" is the last check that
  resolved identities, type errors included; the warning shows on the first check after the move and
  not again, which keeps it a heuristic as D15 says. A pairing is reported only when exactly one new
  ID of the kind has the old definition. The message reuses the rename module's sentence of what is
  keyed by the ID; the fix names `id: "<old word>"` and `relkit rename <kind>`. To stay within the
  file limit, `check-normalization.ts` calls one `nameDiagnostics` for the three name warnings.
- **2.17, 2026-12-13.** Run with the CLI built from the branch after 2.15. Unedited mode: copies of
  the five templates (sources equal to `templates/default/v1`) and a fresh copy of commerce, checked
  and compared with the records of 1.8 in `tests/fixtures/same-ids`: "Same IDs" for all six. Migrated
  mode: the same commerce copy after `relkit migrate --write`, generated output removed and checked
  again: "Same IDs (migrated mode)".
- **2.16, 2026-12-13.** The release is 1.3.0 (deprecated forms keep working with
  `RELKIT_DEPRECATED_*` warnings, so it is a minor), and its guide starts as
  `guides/upgrade/relkit-1-3.mdx`. This phase has four rules, not five: `check-levels`,
  `service-name-lists`, `id-word` and `named-exports`; the guide has a section for each. One
  `relkit migrate` brings an app to the current release, so the 0.9 guide's migrated example now ends
  with named exports: its `src` files are what the command writes today, the stand-in handle registry
  reads the `orders` export, and the test accepts the `named-exports` findings and the
  `service-name-lists` note that the maps stay. The docs writer reviewed the catalog drafts of phases
  1–2 and the messages of the name, rename and identity checks. Its note for phase 3: the JSDoc of
  `AppCheckConfig.idFormat` promises entry keys, channel event keys and schedule IDs, while
  `RELKIT_ID_FORMAT` checks only an `id` in a name-form service today.
- **2.18, 2026-12-13.** The `effect-reviewer` checked the phase against the use-effect skill and,
  by hand, every trait in `.agents/traits`: the traits server fails on start (`Config.redacted is
not a function`, `traits.ts:10`), so `check_traits` ran on no file of this phase. Fixed from its
  findings: a converting service stops on a one-word `id` (maps store it as written, the name form
  would prefix the service), non-member descriptors of the folder keep a stored ID that would move by
  writing it as `id` (a prompt's and constants' options are their second argument), a rename refuses a
  move onto another file and rewrites a barrel's `export … from` as `export { new as old }`, so the
  barrel keeps its public name and files importing through it still resolve; a folder file whose
  stored ID cannot be written (no options object, or a one-word ID) stops the conversion; a reserved or malformed new name is
  `RELKIT_RENAME_INVALID`, a function of a map service is `RELKIT_RENAME_MAP_SERVICE` (its name is its
  member key), the identity record is decoded with a Schema and written through a temporary file, and
  the nested ternaries and unchecked casts it named are gone. Kept as they are, by the order AGENTS.md,
  then the skill, then existing code: the 250-line limit of AGENTS.md over the skill's 200;
  `bun:test` for CLI tests, as the package does; direct named imports in the CLI rather than barrels
  and namespaces; native arrays in pure CLI helpers; and short comments on internal helpers. D15 lists
  the kinds whose rename needs `--accept-identity-change` without agents and tools, while D1 counts
  their IDs as kept; this phase follows D15 and the editor plugin phase (7.x) revisits it. Left for a
  later phase: one table per concept for the kind lists (`MAPS`, `LIST_KEY`, `KEEPS`, `DURABLE`), a
  tagged rename result, the `unbound.` prefix (the relkit helper is not exported to the CLI) and
  `domainArtifact`'s positional parameters.
- **3.1, 2026-12-13.** The list form is typed as task 1.2 proved, in the one signature of
  `defineFunction`, `defineTask` and `defineEventFunction`. Its kinds are those of the map form plus
  `constants` and `prompts`, which the list form declares by name instead of reading them ambiently;
  `Relkit.Names` gains `Databases`, keyed by database service. A task's list follows the map form's rule
  that a task declares no functions or events. The runtime keeps a list as a frozen list of names, and
  refuses lists and maps mixed in one `dependencies`. The wrong-name error now names the valid names: a
  wrong name is checked against an object type that carries them, so it no longer meets its own literal
  as `never`. `FunctionDependencyList` is the one new public type; the rest stay internal.
- **3.2, 2026-12-13.** The manifest already imports and binds every descriptor module, so the name index
  is filled at that same bind: `bindDescriptorIdentity` records the descriptor under its kind and name
  and the engine resolves a list from it. The manifest gains no second table. A name two IDs of one
  kind share resolves to neither. A list is resolved to name-keyed declarations before the clients are
  built, so every client takes the map form's path (identity, trace, edges, bridge); the clients are
  then nested by service. Constants and prompts in a list are read from the resolved application
  context: a constants entry gives the values of its keys. A name nothing is bound to fails the
  invocation, with a message naming it; `relkit check` reports it earlier. The graph resolves lists
  against the normalized descriptors by `nameOfStoredId`. In the prepared build a function that
  another calls by name stays eager, since the list finds it by its bound identity. `Names.Databases`
  gives `database` for the default database, and every database service by its name.
- **Budget, 2026-12-13 (for the owner).** The list form still breaks the 500-function reload budget after
  phase 3's resolution. Measured with the published benchmark, each generated function listing one
  neighbour (`functions: ["s<k>.f<n+1>"]`), and the app's `tsconfig.json` naming
  `.relkit/generated/context-registry.d.ts` as the templates do. Three runs, one at a time, on darwin/arm64
  (M1 Pro, local): reload p95 2313.7, 2140.0 and 2177.1 ms (median 2177 ms) against 2000 ms. Reload medians
  were 1848.8, 1836.3 and 1786.2 ms. One baseline run without lists on the same host: p95 1884.7 ms
  (median 1820.1 ms). `relkit check` added -25.8, -68.7 and 176.8 MiB to `tsc` (budget 150 MiB), but the
  project's own `tsc` peak rose from 643 MiB to about 1.6–1.7 GiB. Cause: reloads never wait for types, and
  the medians are unchanged. The tail comes from the dev session's parallel type-check pass, which costs
  about 3.2 s and 750 MiB per pass with lists against 0.9 s without (`tsc --generateTrace`,
  TypeScript 5.9). TypeScript instantiates the array members of the contextual list type once per distinct
  list of names (about 1800 copies at 500 functions). Neither the registry, the whole-service entries nor
  the client mapping is the cost: switching off name validation, the strict constraint and the list context
  together still leaves 2.05 s. Options for the owner: accept the list form's p95 at 500 functions, give
  the dev session's checker a lower priority or a delay after a save, or keep the budget and find a list
  typing TypeScript does not instantiate per tuple. The published benchmark declares no dependencies, so
  CI's budget run does not see this.
- **3.3, 2026-12-13.** A whole-service entry's type is what the service lists for the kinds a service lists
  (functions, events, tasks, jobs), read from the tuple of a list-form service in `Relkit.Names.Services`.
  For a map-form service, a service the registry does not have, and the other kinds, it is every name of
  the service. Types cannot know which file asks (D6), so inside its own service the entry is typed as from
  outside. An internal member there is named one by one; the graph and the runtime give every other member
  of the own service. In the graph, a whole service of another service gives the members it lists, and the
  kinds a service cannot list give nothing from outside (the check reports the entry, 3.4). A whole service
  of its own gives every member but the declaring descriptor.
- **3.4–3.8, 2026-12-13.** `RELKIT_DEPENDENCY_PRIVATE` and `RELKIT_DEPENDENCY_CYCLE` are normalization
  errors over the resolved lists; a listed name that names nothing is `RELKIT_MISSING_TARGET`, beside the
  type error. A service lists only functions, events, tasks and jobs, so a cache, bucket, channel, agent,
  email, PDF, constant or prompt of another service is always private, one by one or whole. The private
  finding points at the other service's `service.ts`. A cycle is found per strongly connected component
  and reported once, on its first function, with the shortest path back to it. `RELKIT_DEPENDENCY_UNUSED`
  and `RELKIT_HANDLE_IN_HANDLER` read handler syntax in the check's probe plan, as `check.unusedErrors`
  does, and always run; their levels are applied with the rest. A context handed on whole, or a path that
  stops above an entry, counts as using it. Only `getRelkit()` inside a `defineFunction`, `defineTask` or
  `defineEventFunction` handler is reported. The map-form deprecation is reported from the extracted
  descriptors beside the member-map warning, once per definition, with the lists that replace its maps
  where the stored IDs are known, and links `guides/upgrade/relkit-1-3#dependencies-by-name`, a section
  3.11 writes. The catalog text is a draft that 3.11 has `docs-writer` review.
- **3.9, 2026-12-13.** `dependencies-by-name` runs last, after `named-exports`, and reads names from source
  as phase 2's rules do: a dotted `id` (or one `service-name-lists` writes in the same run) gives the
  name; otherwise the name-form service and the file give it; otherwise the encoded stored ID. A
  definition converts whole or not at all: any read the rule cannot follow (the context passed on whole,
  a computed path, a nested or rest destructuring, an entry that is not an imported project descriptor,
  a constant key two descriptors define) keeps every map, with one finding per read. Ambient reads of
  the earlier form are declared: `context.database` adds `databases: ["database"]`,
  `context.constants.<key>` the one constants descriptor that defines the key, `context.prompts.<export>`
  the prompt. Import removal no longer counts a property name (`context.cache.prices`) as a use of the
  binding `prices`; this also corrects `service-name-lists`. `relkit rename` renames list entries under
  `dependencies` and the context paths `<kind>.<service>.<word>` of every kind a handler can list.
  Commerce copy (phase 2's migrated copy, CLI built from the branch): all six map-form definitions and
  the cache fixture converted, `relkit check` passes with no error, every earlier graph edge is present,
  and the only added edge is `uses-database` from `announcements.post-announcement`, its declared
  database. Migrating it found a type cycle the fixtures had missed: a map-form service that holds a
  list-form function made every list-form context circular, because a whole-service entry read
  `Relkit.Names.Services`, whose types include the functions. `relkit check` now writes
  `Relkit.Names.Listed` (each list service's names, as strings) and whole-service entries read that; the
  type fixture has the case (`map-service.ts` and the list-form `quote`).
- **3.10, 2026-12-13.** The engine, not the testing package, accepts clients by kind, service and name:
  for the list form it also keys each nested source under its full name, so the runtime and
  `invokeFunction` share one path, and a source keyed by full name or stored ID wins. Two engine fixes
  were needed for the scenario "a declared client is missing": the engine's
  `DependencyNotConfiguredError` now carries `category` and `dependencyName`, which the failure mapping
  reads to report `RELKIT_DEPENDENCY_NOT_CONFIGURED` (it was a bare provider failure, for the map form
  too), and a cache with no source fails as not configured. A direct test loads no manifest, so after
  migration nothing binds `orders.prices`: a single listed name nothing is bound to now stands for
  itself (`{ ref: { kind, id: name } }`), served by the client the test passes and reported as not
  configured otherwise; a whole-service entry, constants or prompt nothing is bound to still throws.
  `StandaloneFunctionTarget` accepts lists. The rule rewrites `clients` written inline or in a local
  `const`, once per object. Commerce's migrated cache and receipt tests pass on the copy.
- **3.12, 2026-12-13.** Run with the CLI built from the branch after 3.10. Unedited mode: copies of the
  five templates (sources equal to `templates/default/v1`) and a fresh copy of commerce, generated output
  removed, checked and compared with the records of 1.8: "Same IDs" for all six. Migrated mode: the
  commerce copy migrated in 2.17 and again by `dependencies-by-name` in 3.9, checked fresh: "Same IDs
  (migrated mode)".
- **3.11, 2026-12-13.** Written by `docs-writer`. The context page now leads with the list form and keeps
  the map form only as the earlier form linking the guide; the services, testing and check pages
  follow, the guide has `dependencies-by-name`, and `.changeset/dependencies-by-name.md` covers
  `relkit`, `@relkit/cli` and `@relkit/testing`. The skill's references are generated from those pages
  and synced. The docs type check holds a stand-in `Relkit.Names` (`examples/names/names-registry.d.ts`)
  so list examples are checked strictly; it found that `examples/names/orders/service.ts` listed an
  event no file defined, now `orders/events/order-created.event.ts`, and it also holds the names of
  the upgrade guide's migrated example. The guide's 0.8 → current migration test now expects
  `dependencies-by-name` to convert `place-order.function.ts`, and its expected file is the rule's
  output. Verified: `bun scripts/breaking-migrations.ts` (which holds the changelog rule),
  `bun run test:docs` (43 of 43 tasks), `bun run scripts/sync-app-skill.ts --check`, `changeset
status`, Prettier on the changed files. Build pages that include map-form commerce and docs examples
  (events, emails, cache) still show maps until those examples move, which phase 4 can take up.
- **3.13, 2026-12-13.** The `effect-reviewer` (Opus) reviewed the phase in three passes; `check_traits`
  is unavailable here, so it read `.agents/traits` and the use-effect references itself. Fixed:
  `dependencies-by-name` and `RELKIT_DEPENDENCY_UNUSED` now read `onBefore` and `onAfter` with the
  handler (a hook not written inline keeps the maps, and counts as using every entry); at run time a
  whole-service entry gives only what the other service lists (read from the bound service, which the
  manifest binds under its plain ID) and its own service minus the owner, as the graph does; an
  event-only function is never given by a whole service and naming one is
  `RELKIT_EVENT_FUNCTION_TARGET_INVALID` in check and not configured at run time; an empty map becomes
  `[]`; a descriptor bound again under the same stored ID replaces the earlier one in the name index;
  cycles count map entries too, so a cycle through both forms is an error; a name with no client fails
  the invocation as `RELKIT_DEPENDENCY_NOT_CONFIGURED` (a typed failure, with any other throw a
  defect) instead of an internal error; the compiler compares services by name, so a hyphenated service
  (`order-fulfilment`, named `orderFulfilment`) works in whole-service entries, as the engine already
  did; import removal keeps a namespace import; nested ternaries and the long check and plan functions
  are split. Accepted, not changed: the prepared build loads every called function eagerly, in both
  forms, because the graph stores both forms alike and telling them apart needs a graph schema change;
  the map form is deprecated, so the cost goes with it. `FunctionDependencies` is now a union, so
  `interface X extends FunctionDependencies` no longer compiles; the earlier shape stays exported as
  `FunctionDependencyMap` from `relkit/functions`. The kind tables declared in more than one package,
  `unknown` in new code and inline `import()` types match existing RelKit code and stay with 2.18's
  deferral of one table per concept. Left for phase 4: `relkit rename` does not rename test `clients`
  by name, and a `const clients` shared by two `invokeFunction` targets is rewritten for the first only.
- **4.1, 2026-12-13.** A named option keeps the name in a data property the compiler reads: a job's
  `taskName`, a tool's `targetName`, an agent tool entry `{ name, ref }`, and `declaredErrors` for
  the authored error list. The runtime fields (`task` and the fields a job copies from it, a tool's
  `target` and `invoke`, the entry's `ref`, `errors`) are getters that look the name up once the
  manifest binds it, and are undefined before. A job's schedules, admission and client are checked
  against the task's schemas when its `task` is first read, not at definition. `rateLimit.store`
  takes only caches whose value type is a number, and any string while the registry is empty.
  `http.transform` also takes the stored IDs the registry's transforms declare. The registry needed
  no new interfaces: Tools, Errors and Transforms existed. LangChain's adapter hands named entries
  through as they are; its own `copyAgentTools` accepts them.
- **4.2, 2026-12-13.** The compiler rewrites each name to the value the import gives, in the normalize
  pass before implicit jobs are found (`normalize-named-references.ts`), so later passes, the graph
  and the manifest need no name-specific code. It builds its own name index because the phase-3
  index needs the reference index of a later pass. A name nothing has stays a reference to itself
  and gets the existing checks (`RELKIT_MISSING_TARGET` for jobs and errors, the tool, agent and
  rate-limit checks otherwise). An agent's client contract gets the tool's schemas from its
  function, as an import gives them. A cache whose value is not a number is a type error and still
  `RELKIT_RATE_LIMIT_STORE_INVALID` at check.
- **4.3, 2026-12-13.** The compiler resolves an event's name to its stored ID before the trigger is
  made. A stored ID whose name is spelled otherwise warns with a new deprecation-class code,
  `RELKIT_DEPRECATED_EVENT_ID`, at the level of `check.deprecated`; a stored ID that is its own
  name, or a one-word ID, does not warn.
- **4.4, 2026-12-13.** `context.fail` is on the handler context only when `errors` lists at least one
  name, and takes only the listed names; an imported entry gives no `fail`. Functions and event
  functions gained an `Errors` type parameter, inferred from `errors`, so the context can see the
  names; tasks already had one. The data argument may be left out when the error's schema accepts
  `undefined`. At run time the engine adds `fail` from the descriptor's `declaredErrors` when it
  builds the context; it throws `create(data)`, so invalid data is the same defect a thrown instance
  gives, and a name not listed or not bound throws a TypeError. Hooks get no `fail`. The type test
  for unreachable code checks that the call is `never` and that it narrows through a binding with a
  declared type; a bare call on the inferred `context` does not narrow (1.3). The deprecation is read
  from syntax: `new X(...)` where `X` is listed in `errors` by import, and any call of RelKit's
  imported `fail` helper, inside a function, task or event-function handler; `failEffect` is not
  reported. Rule `context-fail` rewrites only a raise that is thrown or returned by the handler
  itself, names every imported entry of the list, adds a context parameter when there is none,
  removes unused imports, and leaves a destructured context, an unnamed error or any other use with a
  finding. It runs on `src/` only. `check.unusedErrors` still ignores errors listed by name.
- **4.5, 2026-12-13.** A route map's target is a name only, never an imported function: the map is the
  name form, and a service with member maps has names too (2.7). The descriptor keeps the name under
  `targetName`, and `target` is a getter that reads the function once the manifest binds it, as a
  named tool does (4.1). The compiler gives the route the function's value right after identities
  are resolved and before route contracts are inferred (`normalize-route-targets.ts`), so inference,
  the HTTP checks, the graph and the manifest need no map-specific code; a name no function has is
  `RELKIT_MISSING_TARGET`. Since the output is unknown at definition, `stream` is checked for its shape
  there and against `streamOf` by `relkit check` (`RELKIT_ROUTE_RESPONSE_INCOMPATIBLE`). A raw route's
  `id` was already optional; a map entry's `id` evidence is read per method from syntax. `ALL` keeps
  the rule that it is for Better Auth routes. `routes` (from `defineRoutes` or `defineServiceRoutes`)
  beside a named method is `RELKIT_ROUTE_EXPORT_METHOD`, no new code; a default
  `defineServiceRoutes` map beside named methods keeps its earlier behaviour. `defineRoutes` is
  exported from `relkit/routes` and `defineRoutesEffect` from `relkit/effect`; the root `relkit`
  export waits for the export map (phase 7). The compiler's name index moved to
  `normalize-name-index.ts`, shared with 4.2's pass.
- **4.6, 2026-12-13.** Middleware and raw-route clients are built from the handle `getRelkit()` reads:
  `createRuntimeHandle` records its options, and `declaredClients(ownerId, dependencies)`
  (`engine/handle-clients.ts`) resolves the names with phase 3's `resolveLists`, builds them with
  `buildDependencyClients` and nests them with `nestClients`, calling as `system`; they are built once
  per handle and declaration. The clients carry only the declared kinds, so `relkit.cache` without a
  cache entry is a type error. Constants and prompts cannot be listed there (the handle has no resolved
  constants); a module imports them. `dependencies` is the list form only and is checked at definition.
  Middleware and raw routes are outside every service, whatever their stored ID begins with
  (`orders.export`): functions, events, tasks and jobs must be ones their service lists, as for a route
  target; a single cache, bucket, channel, agent, email or PDF of any service may be named, as the
  handle gives them all; a whole service gives only what it lists. `defineMiddleware` gained a third
  overload `{ dependencies, provides?, handler }`; `TypedMiddlewareOptions` gained
  `dependencies?: never` so a wrong name is one error on the string. A raw handler with dependencies is
  typed `(request, relkit)`; `RawRouteDescriptor`'s handler bound widened to `RawRouteHandler`. In
  `defineRoutes`, each method's dependencies are a type parameter of their own, so each handler is typed
  by its own list; a wrong name there is one error on the entry, not the string. Graph edges use
  `addDependencyEdges` (`calls-function`, `enqueues-job`, …) and the lists get `checkDependencyLists`.
  The Bun/Node runtime test is a Vitest file (`packages/relkit/tests/runtime-hono/declared-clients.test.ts`)
  run with `node node_modules/vitest/vitest.mjs` and `bun x --bun vitest`, as `runtime-features.sh`
  does; it is not yet in a CI suite. The route-map end-to-end test serves the compiled plan with
  `Bun.serve` (`tests/integration/http/route-map-target.test.ts`).
- **4.7, 2026-12-13.** `RELKIT_HANDLE_UNDECLARED` is read from syntax
  (`check-probes/handle-outside-checks.ts`): `getRelkit()` inside an inline handler of `defineMiddleware`
  (both forms), `defineRoute` with a handler, and each handler entry of `defineRoutes`. A handler
  written elsewhere and helpers it calls are not read. `server.onStart`, scripts and function handlers
  are never read by this rule.
- **4.8, 2026-12-13.** The guard's second argument is `ChannelGuardContext<Dependencies>`: `request`,
  `auth` typed as a function's `context.auth`, and `DeclaredClients` of the list (4.6's types). The
  runtime builds it on every guard call, inside the bounded authorization callback, from the
  application's `trustedContext` result, the request, the request's auth (a null-session lookup when
  the application has no auth, as middleware gets) and `declaredClients(channelId, dependencies)`; so a
  missing handle or a failed client call denies like any guard failure. A `trustedContext` that returns
  a non-object still reaches a guard that declares nothing unchanged. Presence `resolve` keeps the
  trusted context and gets no clients. `dependencies` is the list form only, checked at definition by
  `declaredClientList`, and needs `client.authorize`: without a guard it is a definition error. To
  accept typed guards, `ChannelDescriptor`'s `Client` bound now takes a guard of any context
  (`ChannelGuard<P, never>`). A channel is outside every service, like middleware: its guard may name
  only what a service lists, even in its own service. The runtime test is
  `tests/runtime-rpc/runtime-hono/realtime-guard-clients.test.ts`, which the `runtime-rpc-realtime`
  suite already runs on Bun and Node by its `realtime-` prefix.
- **4.9, 2026-12-13.** Both codes are read from syntax by `relkit check` only, beside
  `RELKIT_DEPRECATED_ERROR_INSTANCES` in the probe plan (`check-probes/route-export-deprecation.ts`,
  `check-probes/reference-import-deprecation.ts`); `relkit dev` and the running application print
  nothing. `RELKIT_DEPRECATED_ROUTE_EXPORTS` is one warning per `defineRoute` or `defineServiceRoutes`
  call, and per `defineRouteEffect` or `defineServiceRoutesEffect`, since `defineRoutesEffect` replaces
  them; a route's imported target needs no second warning. `RELKIT_DEPRECATED_REFERENCE_IMPORTS` is
  one warning per definition or call: a `task`, `target` or `tools` of `defineJob`, `defineTool`,
  `defineAgent` (and their Effect forms) that is not written as names; each `.asTool()` call; the
  first argument of `http.transform` or `httpEffects.transform` that is not a name; and a `store` of a
  `rateLimit` inside a route factory call. Names are strings, lists of strings, or a top-level `const`
  of the same file holding one; anything else, an imported list of names included, is reported. A
  rate limit kept in a separate object and passed by variable is not read. `getOrder.asTool()` listed
  in an agent's `tools` warns twice, once for each place. The check-diagnostics golden leaves out the
  two codes (its routes and tools use the forms on purpose, and the codes do not depend on the
  compiler version); `project-typecheck.test.ts` now expects the route warning on its `defineRoute`.
- **4.10, 2026-12-13.** `route-map` moves a file only when every export is a plain
  `export const METHOD = defineRoute(...)`; if any entry fails, the whole file stays with a finding.
  An `id` equal to the derived route ID is dropped and any other kept. Comments move above their map
  entry. A raw handler that reads `service.member` gets `dependencies` and a `relkit` second
  parameter; when it cannot be followed the route still moves, with a note. The Effect route
  factories are listed, not moved. `references-by-name` leaves `errors` to `context-fail`; `asTool`
  becomes `defineTool` with `target` first and its `id` kept, and an `asTool` without `id` is listed.
  The rate-limit object `{ ref: { kind: "cache", id } }` becomes the cache's name. References outside
  `src`, and in a `src` file imported directly from outside it (a test), are listed, not rewritten:
  a name resolves only once the app's manifest is bound, and commerce's tool-approval test calls the
  tools without it. `relkit rename` matches whole-name strings in the new positions and gained a
  `transform` kind (`src/routes/transforms/<service>/`). `service-name-lists` now treats
  `defineGraph` as an agent, so a LangChain graph without `id` keeps its stored ID. Migrating
  commerce found two bugs, fixed here: the route check rejected a named stream target (it saw a
  schema snapshot), and the generated route-module check rejected a raw map entry with
  `dependencies`.
- **4.12, 2026-12-14.** The check compares stored IDs, route IDs, the 22 OpenAPI operations of commerce, client names, job names, entries, channel events and schedules. It ran unedited on the five templates and commerce after relkit and the CLI were rebuilt, and migrated on a fresh commerce copy after one `relkit migrate --write` run. All pass. The first try needed two runs: every rule planned from the project as it was before any rule ran, so `service-name-lists` kept seven member maps that routes still read, though `route-map` had just rewritten those routes. Fixed: `applyCodeRules` now runs the rules again over their own result, with fresh sources each pass, until a pass changes nothing (at most five passes, else a finding asks for another run). Changes keep the original text as `before`, so the write stays one transaction. Findings are those of the last pass plus those of each rule that changed a file in an earlier pass. `packages/cli/tests/migration/codemods/single-run.test.ts` checks that a second run changes nothing; it fails with a single pass. On commerce, one run changes 74 files, a second preview changes none, tsc is clean and same IDs hold in migrated mode.
- **4.11, 2026-12-14.** Templates, commerce and `relkit add route` still use the earlier forms until
  8.1, 8.2 and the scaffold work, so the new forms are shown from new type-checked files under
  `apps/docs/examples/names` (route map, raw entry and middleware with `dependencies`, channel guard,
  job, tool, agent, error, rate-limit cache), registered in its stand-in `Relkit.Names`; pages that
  include a template or commerce route keep it, marked as the earlier form. Changed: routes define,
  raw handlers, middleware, rate limits, realtime channels and access, jobs define, agents tools,
  concepts errors and context, operate check; guide sections `context-fail`, `route-map`,
  `references-by-name` (the event's stored ID is a note there: no rule rewrites it, and the catalog
  links no anchor for it); changesets `route-map.md` and `references-by-name.md` (with
  `@relkit/langchain`). The skill references are generated, so `data/derived-outputs.json` now also
  takes jobs' "Expose a job", raw handlers' "Call what the handler uses", middleware's "Define
  path-scoped policy" and access's "Call services in the guard". Catalog texts kept; the migrate
  pass-limit finding reworded. Two type blockers fixed: a channel with a guard no longer fitted a
  map-form `dependencies` entry (`DependencyRefLike.dependencies` now also takes lists), and a program
  reaching `dependency-names.types.ts` without `runtime-handle.types.ts` lost `Relkit.Names` (the
  client package's docgen); the first now imports the second. The 0.9 guide's migration test now
  expects the route-map, id-word and converted service output, since one run reaches every rule.
  Verified: `bun scripts/breaking-migrations.ts`, `bun run test:docs` (43 of 43),
  `bun run scripts/sync-app-skill.ts --check`, `changeset status`, `bun run test:types`.
- **4.13, 2026-12-14.** The Effect reviewer found no behaviour bugs. Fixed: two doc blocks that new code had split from their declarations (`normalize-event-function.ts`, `define-named-job.ts`), a `yield*` inside a ternary (`define-routes.ts`), stale wording in three places, and `RouteMapShape` declared after its first use. Also fixed its first advisory: `namedDescriptorLookup` no longer remembers its first hit, and a named tool keeps its copied target and invoker only for the descriptor they came from, so a second load of the app in one process uses the new bind. Kept, as advisories: a tool listed once by name and once by import is not caught as a duplicate (both checks compare before the bind; a later `relkit check` rule can compare stored IDs); a channel guard gets a frozen shallow copy of the `trustedContext` result, an undocumented runtime option; and seven function bodies at or over 50 lines that this phase grew (`defineToolEffect`, `defineChannelEffect`, `buildHandle`, `route-probes.ts`, `rename-plan.ts`, `dependency-list-checks.ts`, `service-name-lists-folder.ts`). Each file is within 250 lines, and splitting them is not needed for this phase.
- **5.1, 2026-12-14.** `http.override` is a new request kind, `override`; the compiler merges it with the inferred mapping into one `input` mapping, so the runtime plan is unchanged. A path parameter that an override field reads is not inferred again. Override routes decode text sources by schema, as inferred routes do. The key error lands on the key in route maps and service route maps; in `defineRoute` and `defineRouteEffect` the target is not known yet when the key is checked, so the error lands on `request`. `httpEffects.override` is unchecked. Verified: type tests, 3 compiler tests, 3 HTTP runtime tests, routes vitest 41 of 41 plus the new construction test.
- **5.2, 2026-12-14.** A task's `job` keeps the implicit job even when other job files bind the task; only a designated default (a job with `default: true`, or the only job of the task) conflicts, reported as `RELKIT_JOB_BINDING_INVALID` at the task with the job file as related. A task job with `client` is not private. `connection` is stored as the job's `service`. The schedule is checked as a job file's is, against the task's input. Verified: 4 compiler tests (the plan's job carries the schedule the server's native worker reconciles), 2 runtime tests, type test; a commerce copy with its cleanup job folded into the task has the same job name, durable ID and schedule ID.
- **5.3, 2026-12-14.** `name` is optional in `defineJob`. With an `id`, the runtime names the job after the id's last segment; with neither, the ID stays unbound and `name` reads the bound ID, which the compiler sets to the file's word (a job's ID defaults to its name). A defaulted name meets the job name grammar, reserved set and uniqueness like a declared one; the uniqueness error now names the other file and suggests declaring another name. The convention check compares a declared name with the file's word when the source writes no `id`, else with the stored ID's word, and stays a warning. Verified: 3 compiler tests, 1 convention test, the full compiler suite (470 of 470), commerce same-ID check unchanged (client names, jobs, schedules).
- **5.4, 2026-12-14.** The rule plans from every source at once, so the task file and the job file agree in a pass, and runs last. It folds only in name-form services, only named exports, and only when nothing else names the job: a `jobs` list or `jobs.<service>.<name>` path elsewhere, an import of the job file, another job for the task, an option other than `schedules`, `admission`, `client`, `connection`, or other statements in the file keep it, with the reason. Folding removes the file, so code migrations can now remove files: a rule returns `removed`, the receipt has no `after` for it, and rollback restores it. The job file's doc comment is not moved. On commerce both job files stay: cleanup's name is not the task's export name, and export-orders is listed by name. Verified: 5 rule tests, codemods 88 of 88 (single run included), commerce migrate, check and same-ID check in migrated mode, a folded commerce copy with the same snapshot, and rollback.
- **5.5, 2026-12-14.** `envVar` is the builder and `env` a second binding of the same value, marked `@deprecated`, so editors strike `env` out. Both are exported from `relkit/config` and from the `relkit` root, which already exported `env`; the root list gains `envVar`, and an import of `env` from either is reported and rewritten. `RELKIT_DEPRECATED_ENV_BUILDER` is one warning per `env` import specifier (type-only imports and re-exports are not read). Rule `env-var` turns the import into `envVar` and renames the local binding's uses, `env as binding` included; when `envVar` is already a name in the file or another declaration has the local's name, it writes `envVar as <local>` instead, so no binding changes. Commerce's `relkit.config.ts` (`env as binding`) and `src/platform/env.ts` (`env as envFactory`) become `envVar`. Verified: config tests 10 of 10 (`env-var.test.ts`: same resolution, projection and binding refs), rule tests 6, compiler tests for the code, catalog test, breaking-migrations check, commerce migrate (tsc clean, same IDs in migrated mode).
- **5.6, 2026-12-14.** The runtime keeps the clients built under stored IDs and adds the service keys to the same guarded map (`withNestedNames`, `engine/handle-clients.ts`); a service is guarded too, so an unknown service or name throws `DependencyAccessError` as an unknown ID does. The service and word come from `nameOfStoredId`, split at the first dot; an ID key spelled as a service keeps its client and that service is not nested. Types: `HandleById` (a homomorphic map, so a key's `@deprecated` note survives; the earlier `keyof M & string` map dropped it) intersected with `HandleNested`, which nests every name of `Relkit.Names.<Kind>` as the list form does. The generated `Handle{Caches,Buckets,Channels,Agents}` give each key a `@deprecated` note naming its nested path, only for an ID whose name is two identifiers. `RELKIT_DEPRECATED_HANDLE_KEYS` and rule `handle-paths` read any `<expr>.{cache,buckets,channels,agents}["a.b"]` from syntax, whatever the receiver, since a handler's context never holds dotted keys there; an ID of one segment, or three or more, or whose word is not an identifier after camelCase, is left and not reported. The rule keeps `?.`. `importPath` moved to `context-registry-paths.ts` to keep `context-registry.ts` under 250 lines. Verified: type fixture (`registry-names/handle.ts`: both forms, same client type, the language service marks the ID keys deprecated), runtime tests 4 (`runtime-handle-names.test.ts`), handle, declared-clients and realtime guard tests, compiler tests, rule tests 3, commerce migrate (`scripts/seed.ts` becomes `relkit.agents.orders.orderSupport`, tsc clean, same IDs in migrated mode, a second preview changes nothing).
- **5.7, 2026-12-14.** The key reaches an adapter in one place, `withVariables` (`app/app-entry-normalization.ts`), which now treats `providers` as it treats `database`, `cache` and `storage`; no adapter's code changed, only its doc comment. `<KEY>` is the existing `upperSnake` of the stores (upper case, every other character `_`), so `liveFeed` gives `LIVEFEED_`, not `LIVE_FEED_`; one rule for every store. The two-entries check is narrowed, not removed: two `providers` entries of one adapter without options still fail when their keys give one prefix (`live-jobs`, `live_jobs`), with `RELKIT_APP_ENTRY_NAME_CONFLICT`, which the store-prefix and job-key checks also use; its catalog text says so. A missing variable now reads `JOBS_INNGEST_BASE_URL or INNGEST_BASE_URL`. Tests: one helper, `tests/fixtures/providers/entry-variables.ts`, runs the four scenarios through `defineApp` and connection resolution, called from each package for `resend`, `usesend`, `ses`, `inngest`, `trigger`, and for `postgres`, `mysql`, `mongo`, `redis`, `s3` and `sqlite`, which had the rule already. `aiSdkModel()` and `langchainModel()` declare no variable (the model's SDK reads its own key), so nothing is prefixed and they are not in the helper.
- **5.8, 2026-12-14.** Listings that name the prefixed variable and its fallback: the startup check (it already did), the Inspector's email destination (`missingEntryVariables`, now `EMAIL_RESEND_API_KEY or RESEND_API_KEY`), the Inspector's provider page (topology now carries `fallback`), the built server's "reads" line and the graph's `namedValues` (both already did; the commerce graph test now checks the email entry), and the configuration reference (its paragraph, and new rows for the Resend, useSend and SES variables). Of the places task 1.7 listed, `relkit env` lists only the `defineEnv` contract, the `relkit docker` Dockerfile lists no variable, and its compose file writes only `database`, `cache` and `storage` services, so none of them lists a provider variable and none changed. `relkit add email` still writes the plain name to `.env.example`, which every entry reads as its fallback; task 5.9 rewrites that scaffold. Regenerating the docs also wrote pages that earlier tasks' changes were waiting for, and `test:docs` needed the inventory row of `relkit-1-3.mdx` set to its 333 lines, which an earlier task had left at 276. Verified: `bun run test:docs` (43 of 43 tasks, docs tests 305 of 305), the startup-check, Inspector and `relkit dev --send-emails` tests.
- **5.9, 2026-12-14.** The category form is flattened when `defineApp` normalizes entries: profiles stay keyed by entry key, so the stored name and the prefix (`<KEY>_<VAR>`, then `<VAR>`) are the key only. Which form was written is kept in `entries`: category entries under `providers.<category>`, flat ones under `providers`. A new descriptor key was tried first and failed the CLI's allowed-keys list (an older CLI would fail the same way), so none was added. A record without `kind` is a category; any other value is an entry. The two forms in one object and an unknown category key are `RELKIT_PROVIDER_CATEGORY`, as is an adapter in the wrong category; the types put the error on the entry (a wrong category, an unknown key, and only the flat entries of a mixed object). `relkit check` reads `entries` and warns `RELKIT_DEPRECATED_PROVIDER_MAP` at the config with the category form of the same keys; it now keeps the code of a coded `defineApp` error instead of `RELKIT_CHECK_FAILED`. Rule `provider-categories` decides each entry's category from its factory's package (ai-sdk, langchain; inngest, trigger; resend, usesend, ses), follows a top-level const once, keeps one-line or multi-line layout and comments, and leaves a finding for a spread, a non-inline object or an unknown package. `relkit add email` writes `providers: { email: { default: <factory>() } }`, and on a flat map runs the rule first (a finding stops the scaffold); discovery reads category entries. `scripts/same-ids.ts` gained a `resolved` section from the graph's `uses-provider-profile` edges (a database service has no edge); the records were refreshed by adding that field from unchanged trees. Verified: config tests 42 (`provider-categories`, `app-entries`), type tests, check tests 5 (`check-provider-categories`), rule tests (codemods 101 of 101), scaffold tests (`add-email-provider-acceptance` 6, scaffolding planning and layout 7, discovery 3), the email check and `--send-emails` tests, diagnostics tests 35, commerce flat (one warning, same IDs), commerce in the category form (same resolved entries) and after `relkit migrate --write` (same IDs in migrated mode, a second preview changes nothing), the five templates (check and same IDs), `bun scripts/breaking-migrations.ts`, docs tests 305 and docs `check`.
- **5.10, 2026-12-14.** The selection did not change; only the code did. A feature with two or more entries that can serve it, none keyed `default`, and no `connection` was `RELKIT_PROVIDER_PROFILE_UNKNOWN` (recorded in `evidence/spike.md`) and is now `RELKIT_CONNECTION_REQUIRED` with the names listed, in the provider pass, the database-service check and agent state; a `connection` that names no entry keeps `RELKIT_PROVIDER_PROFILE_UNKNOWN`. The two catalog entries point to each other. Category entries take part through `entryGroups`, so `selectDefaults` and the job-service check read every group; the job-service rule is unchanged. Verified: compiler tests 23 (`connection-selection`: named, only, default, a default that cannot serve, no choice, and a missing name, on `database`, `cache`, `storage` and `providers.email`, plus the job-service rule), the email-selection, event-function and store-required tests, and commerce's `resolved` entries unchanged in both forms.
- **5.11, 2026-12-14.** Entries are read from the descriptor's `entries`; a replacement keyed by an entry applies to every capability that entry binds. `app.fakes` keeps its earlier keys beside the new ones (caches by ID, capability-keyed providers); an entry key wins over an earlier key of the same name, and `providers.email` merges both. A database entry's own database is the database service, not a fake; its event and job bindings get fakes. A model has no fake, so under `fakes: "all"` an agent's model entry fails the start until `replace` gives it one. A category key reaches flat entries too, so `app.fakes.providers.email.<entry>` works on a flat map. The deprecation is one code for both earlier forms, warned once per process when the test starts (`relkit check` does not read tests). Rule `test-fakes` writes the category form for job, model and email entries (a job entry that is a database key goes under `database`), and leaves a finding for a spread, a non-inline object, an existing `replace` or one entry replaced under two capabilities. `replace` values are typed as `object`. Verified: entry-fakes tests 11 of 11, testing vitest 53 and bun tests 54 (mongo and mysql not run), testing typecheck, rule tests 4, catalog test, commerce migrate (both tests move to `replace`).
- **5.12, 2026-12-14.** `connection` and `model` become the descriptor's existing `model` selector (`entry` or `entry:name`), so the graph, runtime and stored IDs do not change; both model profiles already treat `entry:name` as a model name on the entry's provider. `langchain()` and `aiSdk()` gain a `Model` type parameter so `connection` beside an adapter model is a type error, and also a runtime TypeError. A `connection` with `:` or an empty name is refused; `DefineAgentOptions` is now a type alias. `RELKIT_DEPRECATED_AGENT_MODEL` is read from syntax: a `defineAgent` with a string `model`, no `connection` and no `model` in its adapter call. Verified: type fixture `registry-agent-connection`, langchain tests 229 (agent-connection 6), ai-sdk tests 15 (one new), relkit agents tests 27, check probe tests 2, rule tests 2, commerce check (its agents use adapter models and are not reported).
- **5.13, 2026-12-14.** The keys are read from the evaluated descriptors in `relkit check`: the app's `entries`, a channel's `events`, a job's and a task's job `schedules`. Each warning says what is keyed by the key; an entry key or schedule ID gets no rename, an event key names its camelCase form. Rule `event-keys` matches an event key by its text across the project: with `--accept-identity-change` it renames it in `defineChannel` `events`, in `.trigger(params, key, …)` and in the `on` handlers of `useChannel` and `useRealtime` from `@relkit/client`; when the camelCase key already exists it lists it instead. `relkit migrate` refused `--accept-identity-change` (the flag was read but never declared in the parser), so it is now declared and in the help. Verified: compiler tests 4 (`key-format`), realtime test 1 (`realtime-event-key`, in the `runtime-rpc-realtime` job by its name), rule tests 2, parser test, codemods 109 of 109, commerce: check, `migrate --write`, tsc after check, a second preview says nothing to migrate, same IDs in migrated mode; a preview with the flag renames the commerce event key in the channel and `update-order.function.ts`.
- **5.15, 2026-12-14.** After relkit and the CLI were rebuilt, the same-ID check passed unedited on the five templates and commerce. It passed migrated on a fresh commerce copy after one `relkit migrate --write`, followed by `relkit check`, which must run first so the graph exists. The snapshot compares stored IDs (52), job names and durable IDs (2 jobs), schedules (1), and the entry every feature resolves to (13). A second preview of that copy lists findings only, and tsc is clean.
- **5.14, 2026-12-14.** New forms are shown from type-checked files under `apps/docs/examples/names`: `app.config.ts` (`providers` by category, two `ai` entries so an agent needs `connection`), `platform/env.ts` (`envVar`), `orders/tasks/cleanup-orders.task.ts` (`job`), an `override` region on the orders route and a `connection` region on the assistant agent; the export job drops `name`. The docs stand-in `Relkit.Names` gained `PublicFunctions`, which route maps read: without it an override key was checked against `unknown` and failed. Docs examples that used `env`, flat `providers`, a string agent `model` or `resourceProviders` now use `envVar`, categories, `connection` and `fakes: "all"`; included template and commerce code keeps the earlier form with a one-line note (testing, jobs, Sentry, OTLP, Redis, observability). Email entries in examples are keyed `default`, and the Inngest and Trigger.dev examples `jobs: { default: … }`, so the pages' variable tables stay exact; each integration page says what another key reads. The eval fact on the environment page moved from `env.secret()` to `envVar.secret()`. JSDoc examples in `relkit/config` and the email, ai-sdk and langchain adapters, and three email adapter messages, now write `envVar` and the category form (text only). `http.override` got its own changeset (`http-override.md`), split from `task-job.md`. Skill references: `derived-outputs.json` adds requests' "Map some fields, infer the rest", jobs' "Or configure the task's own job", application's "Name your stores", adapters' "Bind models through profiles", and renames testing's section to "Fake every entry" (anchor kept). Verified: `bun scripts/breaking-migrations.ts` and its unit test, `bun run test:docs` (43 of 43, docs tests 305 of 305), `bun run scripts/version-status.ts`, `changeset status`, `bun run scripts/sync-app-skill.ts --check`, docs `tsc`, `bun scripts/user-text.ts`, the resend, usesend and ses tests (35).
- **5.16, 2026-12-14.** Fixed from the phase 5 review. `handle-paths` and `RELKIT_DEPRECATED_HANDLE_KEYS` read a key only on the handle (`check-probes/handle-receivers.ts`): a `getRelkit()` or `createRelkit()` call imported from `relkit`, awaited or not, `.as(...)` on it, or a variable set from one, so `lru.cache["config.json"]` and a context's `cache` map are left; the rule lists a read on another receiver and the check says nothing. `event-keys` renames no key that some channel keeps (its camelCase key exists there) and lists it in the channel that would rename it. `task-job` keeps a job file whose moved options use a name the job file imports, other than the factory and the task binding, and writes no `job` when nothing moves. Removals: a file created then removed across passes is dropped from the plan and the receipt, removing an empty file is kept, and a rollback prints `restore` for a file it put back. `relkit check` keeps a `RELKIT_X: ` code only when the catalog has it (`check-failure-code.ts`). `env-var` writes `envVar as env` when a local `export { env }` names the binding. The handle: two IDs that give one name (`RELKIT_NAME_COLLISION`) are not nested, so they stay reachable by ID only, as `Relkit.Names` leaves both out; an ID spelled as another's service (`orders` beside `orders.prices`) is not nested either, and check reports both as `RELKIT_NAME_COLLISION` and leaves them out of `Relkit.Names`, so types and runtime agree (several IDs under one such service give one warning group) and a 1.x app with such IDs still starts (a first fix threw at handle build; the re-review rejected that as breaking startup). A job without `name` or `id` reads `name` as undefined until its ID is bound (the compiler already treats a missing name as unbound). The provider category map is declared once, `PROVIDER_CATEGORIES` in `relkit/contracts` (not the root), and read by `defineApp`, `relkit check`, the test harness and rule `test-fakes`. Two switches became handler maps with a named fallback, two nested ternaries became functions, `decide()` in `task-job-plan.ts` was split, and the typo in `compiler/jobs/task-job.ts` fixed. Kept: the regex reference scan in `task-job-plan.ts` (it errs to keeping, and imports are now covered); the testing category heuristic and `TestEntryFakes.providers` typing; `DefineAgentOptions` as an alias (agents are Core, so `agent-connection.md` now says an interface can no longer extend it); the type-only import cycle; `.length` checks; file length and `unknown` per AGENTS.md and 2.18/3.13. Verified: codemods 131 bun (plus the 10 Vitest-only files) and Vitest 21 of 21, compiler probe tests 24, full `tests/compiler` 508 (job-word-name updated for the unbound name), relkit vitest 581 (engine, jobs, realtime, app, contracts, declared clients), testing vitest 54 and bun 54, relkit, CLI and testing typecheck, type fixtures 251, file size, konsistent, boundaries, phase0 38, breaking-migrations; a fresh commerce copy after `relkit migrate --write` (`scripts/seed.ts` becomes `relkit.agents.orders.orderSupport`): check with no errors, tsc clean, a second preview says nothing to migrate (14 findings), same IDs in migrated mode.
- **6.1, 2026-12-14.** TypeScript gives a name in a generic position its own literal as contextual
  type, so the type alone cannot show it came from `Relkit.Names`. The plugin takes a string as a
  name when its contextual type holds its text and the text is a key of a `Relkit.Names` interface;
  an `id` value is not a reference. Where two interfaces hold the name (a task and a job), the
  rename's reference finder (`kindsNamedBy`, exported from `rename-names.ts`) picks by where the
  string is written. The definition is the export the registry entry's type points at.
- **6.2, 2026-12-14.** Rename runs `planRename` with a placeholder word; the plan now also returns
  its edits per file (`RenamePlan.edits`), and each edit becomes a rename location, with the text
  around the word as prefix and suffix. An editor writes one typed text at every location and
  cannot move a file, so a name whose word comes from its file name is refused with "rename the
  file, or run `relkit rename … --write`", and so is a rename that writes the word in kebab case.
  A durable kind is refused with the `RELKIT_RENAME_IDENTITY` sentence and the command with
  `--accept-identity-change`. The typed word is not checked (taken, reserved); the compiler reports
  the result. Agents and tools rename like functions, as D15 lists them.
- **6.3, 2026-12-14.** A file rename adds the plan's edits when the file declares no `id` and keeps
  its suffix; the host's module-path edits win where both edit one place, and the moved file's
  edits go to the path the program holds. A durable kind's file still gets the edits, since an
  editor cannot refuse a file move. The host's own `getEditsForFileRename` takes about 26 s on its
  first call over the fixture (all RelKit sources through `paths`); the test allows 120 s.
- **6.4, 2026-12-14.** Deprecations are suggestion diagnostics with category Warning, code 99002,
  source `relkit`, and the text `<code>: <message> <suggestion>` of the check. The six syntax probes
  run on the one unsaved file, without import resolution (a factory re-exported by a local barrel
  is not followed). The forms the check reads from evaluated descriptors (default export, export
  under another word, member maps, dependency maps) are read from syntax; their texts moved to
  `compiler/deprecation-texts.ts`, which the check uses too. A map entry's name comes from the
  registry, `…` where it has none. Deprecations that need evaluation or configuration (event ID,
  provider map, check booleans, app package, Better Auth options, test providers) stay `relkit check`
  only. The stale-registry note is a suggestion with category Message, code 99003, on each compiler
  error at a name, while a descriptor file is newer than the program's `context-registry.d.ts`
  (times from tsserver's server host). The plugin bundle points the CLI's private TypeScript at the
  editor's instance (`editor-typescript.ts`, `scripts/package-editor.ts`), so the shared planner
  and probes never load a second TypeScript.
- **6.6, 2026-12-14.** Same IDs unedited on the five template copies and commerce (check then compare), and migrated on the earlier copy and on a fresh commerce copy after one `relkit migrate --write` and `relkit check`. Phase 6 changes no identity: the editor reuses the rename plan and the check probes.
- **6.5, 2026-12-14.** No editor page existed, so the plugin got an "Editor plugin" section on the runtimes page beside its `tsconfig.json` line (no new page, no navigation change). The section lists what the plugin does, the three refusals with the command to run, and the deprecations that stay `relkit check` only. `SKILL.md` keeps `relkit rename` for agents and adds one line on what the editor refuses. The durable-kind refusal drops "to rename it". Changeset `editor-names.md`.
- **6.7, 2026-12-14.** Fixed from the phase 6 review. Every hook now gets the host's result first and runs RelKit's part in `relkitOrHost` (`editor-project.ts`): a throw is logged through tsserver's logger, when there is one, and the host's result is returned; definition and rename ask the host then. A rename whose descriptor the planner cannot find (`RELKIT_RENAME_UNKNOWN`, such as a tsconfig above the app root) goes to the host instead of being refused. A file rename no longer writes module paths: the host writes every one, and the plan adds only names (the 6.3 test passes unchanged). `fileRenameEdits` copies the sources. The rename plan, the project sources, the registry's names and the list of descriptor files are cached per program in WeakMaps; a file's time is still read on each call, since saving a file changes its time and not the program. A file rename checks the file's kind before reading sources. `kindOfFile` lives beside `descriptorsOf` in `rename-target.ts` and both read only `.<suffix>.ts`. Lists are declared once: the `Relkit.Names` interfaces (`NAMES_INTERFACES` in `context-registry-names.ts`, from which the editor derives its rename kinds), the word-named factories (`WORD_NAMED` in `named-exports-source.ts`), and the listable member keys (`LISTABLE`). `defineEventFunction` dependency maps are now shown, as the check reports them (event functions are of kind `function`). Hooks are one installer each, `initialize` is short, shared helpers moved to `editor-project.ts`, named types to `editor.types.ts` and `compiler/deprecation-texts.types.ts`, and the three functions named take an options object. `scripts/package-editor.ts` throws when no editor TypeScript is recorded instead of loading another copy; the interop's `__esModule` read at load is answered. New tests: a hook that throws gives the host's file rename, suggestions, rename info and definition and logs why; the two-spellings refusal; and the built `dist/editor.cjs` given TypeScript 5.9 runs definition and rename on the names fixture. Kept: the plugin stays synchronous and free of Effect, so plain `.length` checks and `undefined` lookups stay; the 200 versus 250 line limit follows AGENTS.md; the claim that every error is the compiler's own rests on `.relkit/generated/route-module-checks.ts` for route errors.
- **7.1, 2026-12-14.** `scripts/export-importers.ts` counts a path as imported when a file names it in quotes; in a script file its own imports come from the TypeScript pre-processor, so code that the CLI and creator write is its own column. Tests and scripts are shown but keep no path alive. Left out: `apps/docs/content/_snippets` (copies), `.relkit/` output, the generated inventory `docs/api/public.mdx` (it lists every path) and JSON (only `tsconfig` path maps name paths). Ten paths have no importer: `relkit/agents/capture`, `relkit/agents/state-control-requests.types`, `state-provider.types`, `state-receipts.types`, `state-thread-requests.types`, `relkit/agents/thread-transition`, `relkit/config/resolution`, `relkit/functions/descriptor-factory`, `relkit/observability/local` and `relkit/observability/local/queue`. Hand checks of three paths agree.
- **7.2, 2026-12-14.** `relkit/agents/adapter` (`src/agents/adapter.ts`) is `export *` of the sixteen modules behind the per-file paths that only integrations import: `agent-client`, `agent-telemetry`, `agent-validation`, `agent-validation-schema`, `agent-validation-value`, `approval`, `capture-policy`, `client-contract-schema.types`, `define-agent-error`, `define-agent-limits`, `define-agent-support`, `generated-function`, `model-selection`, `observability`, `runtime-events`, `state.types`. Each of those paths now points at `dist/agents/deprecated/<file>.js`, a shim that re-exports, with `@deprecated`, exactly the names it published before from the adapter; the implementation files stay where they were and RelKit's own code keeps importing them, so there is no cycle through the adapter. `relkit/agents/client-events` (public, with API pages) and the paths with no importer are not in the adapter; 7.4 marks the latter. The adapter is listed in `scripts/first-party-exports.ts` like the per-file paths, so it gets no maturity row and no API page: it is for integrations, and applications keep `relkit/agents`. `RELKIT_DEPRECATED_AGENT_SUBPATHS` is read from syntax (`check-probes/agent-subpath-deprecation.ts`): every import, `export … from`, `import()` and `import("…")` type naming one of the sixteen; the editor plugin shows it too. Its text says the paths work until RelKit 2.0, as the spec keeps them for the major. The error page was regenerated (`bun run generate` in `apps/docs`). Verified: `tests/unit/agents-adapter-paths.test.ts` (3: the export map, values by identity against the old dist modules and the adapter, declared names against the old `.d.ts`), the export smoke (`scripts/pack-and-smoke-exports.ts`, Node and Bun), `release-first-party-exports` contracts and no `internal` segment (2), probe tests 2, relkit diagnostics vitest 35, relkit and CLI tsc, CLI build.
- **7.3, 2026-12-14.** LangChain's 87 files were rewritten by running rule `agents-adapter-import` itself, then prettier. The AI SDK imported no per-file path; its approval imports (`approveApproval`, `denyApproval`, `ApprovalRecord`, `PendingApproval`) moved from `relkit/agents` to the adapter, and the conversation and content-sink types stay on `relkit/agents`, which the adapter does not hold. A LangChain test still imports `relkit/agents/thread-transition`, a path with no product importer and outside the adapter. The rule rewrites every specifier form, then merges the file's plain named imports of the adapter (value and type imports apart, repeats dropped); default and namespace imports and re-exports keep their own declarations; it runs last. Both integrations now need the `relkit` release that adds the adapter (their `relkit` peer is `workspace:*`). Verified: langchain typecheck and tests 229 (81 files), ai-sdk typecheck and tests 15, rule tests 6, codemods 122, migration Vitest 21.
- **7.4, 2026-12-14.** The export notes live in `scripts/first-party-exports.ts`: a new `deprecatedExports` map lists the sixteen per-file agent paths (import `relkit/agents/adapter` instead) and the ten unused paths (no replacement). The API inventory (`apps/docs/scripts/public-api-pages.ts`, through `public-api-manifests.ts`, the only docs script the boundary check lets import it) prints them as "Deprecated subpaths" on the generated `docs/api/public` page and keeps them out of the internal list. No `@deprecated` JSDoc in the ten entry files: they are implementation files RelKit imports itself, and none has an API page, so a tag would mark RelKit's own symbols and show nowhere; the path is deprecated, not the code. Nothing removed, no behaviour change. The 1.3 upgrade guide gains `#agents-adapter-import` (rule, before and after, the sixteen paths) and `#deprecated-paths` (the ten), and the rule order ends with `agents-adapter-import`. Changesets: `agents-adapter.md` (`relkit`, `@relkit/cli`, minor), `langchain-agents-adapter.md` and `ai-sdk-agents-adapter.md` (minor, as every 1.3 changeset). Catalog, probe, rule and shim text left as they were: it matches the other 1.3 entries. `evidence/exports.md` gains a rerun section: the shims, probe, rule and guide now name the paths, so the rerun shows no path without an importer; the 7.1 report stays the record. `bun run check` failed on maturity for `PdfClientFor`, exported by uncommitted PDF work without `@experimental`; the tag was added and the PDF API pages regenerated. Skill references name no per-file agent path. Verified: `bun run check` (boundaries, maturity, sync-app-skill, breaking-migrations, version-status), `bun run test:docs`, `bun x changeset status`.
- **7.5, 2026-12-14.** Same IDs unedited on the five template copies and commerce, and migrated on the earlier copy and on a fresh commerce copy after one `relkit migrate --write` (with `agents-adapter-import` in the rule order) and `relkit check`, on a rebuilt CLI. The adapter path changes imports only, no identity.
- **7.6, 2026-12-14.** Fixed from the phase 7 review; nothing removed, and every deprecated path still resolves. Each export specifier of the sixteen shims now carries `@deprecated` (on the declaration TypeScript ignored it); `tests/unit/agents-deprecated-tags.test.ts` checks every specifier and that the TypeScript 5.9 language service reports 6385 on names imported from the built `agent-telemetry` shim. The sixteen files are listed once for scripts (`agentAdapterFiles` in `scripts/first-party-exports.ts`): `firstPartyExports`, `deprecatedExports` and the export leaves in `release-package-leaves.ts` derive from it, and the unused paths are listed once. The CLI probe keeps its own list (the CLI cannot import `scripts/`, and a list in `relkit` would be public API), so `agents-adapter-paths.test.ts` checks the probe, the notes, the export map, the adapter's re-exports and the shim files name the same sixteen. Rule `agents-adapter-import` keeps `export *` (and `export * as`) of a deprecated path, which would export more names from the adapter, and `vi.mock`/`jest.mock`-style calls naming one (a mock of the adapter would drop its other names), each with a finding; merging keeps comments inside the braces (then one specifier per line) and moves the comments above or after a removed import to the kept one (merge in `agents-adapter-merge.ts`, its type narrowed so no assertion is left). Decided wording, by D20 (the adapter is for integrations): the check, catalog, guide and changeset tell an application to import each name from `relkit/agents` when it exports it (59 of the adapter's 78 names), else from `relkit/agents/adapter`; the rule still points every import at the adapter, the one path that holds every name, and says so. `scripts/export-importers.ts` validates the export map instead of casting, takes options objects, and its types are in `export-importers.types.ts`. `evidence/exports.md` records base commit `5a8f84da6` with the tree uncommitted and that any quoted mention counts, so the unused list is conservative. Guide: "No product code imports these paths". Kept, as decided: the shims import the adapter (D20; none of the sixteen modules has an import-time side effect); JSDoc import types in JS files are not seen, and `require()` never resolved these paths; plain `.length` and `for` loops follow the sibling probes. `PdfClientFor` keeps `export` and `@experimental`: this change's phase 3 dependency lists use it (`functions/dependency-names.types.ts`, `tests/pdfs/dependency-lists.test.ts`). Verified: relkit `tsc -b` and build, CLI tsc (sources and tests) and build, adapter paths 4, deprecated tags 2, probe 2, rule 9, codemods 123, migration Vitest 21, relkit diagnostics 35, editor 278, file size, konsistent, boundaries, breaking migrations, prettier, `bun run test:docs` (the guide's inventory row updated), `bun run check`. Langchain and AI SDK imports are unchanged, so their typechecks were not rerun. `check_traits` skipped (broken).
- **8.1, 2026-12-14.** One `relkit migrate --write` on commerce (no `--accept-identity-change`) made the exports named, function IDs follow their names (`orders.get-order` is `orders.getOrder`), routes `defineRoutes` maps, dependencies and references lists of names, `context.fail`, `envVar`, `providers` in the category form, test fakes keyed by name, and handle paths by name (one line of `scripts/seed.ts`, not its data). A second preview says "Nothing to migrate" and lists 13 kept items: the dotted IDs and agent IDs data is keyed by, `"status.changed"`, the `cleanupOrders` job name and the export job a route names. By hand: the two order tools moved from `asTool` to `defineTool` naming their functions (and the approval fixture), empty `#region` pairs left by removed imports, prettier on three `service.ts`, the Resend comment (`email` entry reads `EMAIL_RESEND_API_KEY`, then `RESEND_API_KEY`), and `check: { deprecated: "error", idFormat: "warn" }`. Database, migrations and seed data hashes are unchanged; `.relkit/state/identities.json` is rewritten by each `relkit check` by design. Bugs fixed, each with a test: rule `named-exports` left a blank line at the end of a file (fixed, the first run rolled back and rerun); the manifest bound identities through a target, task, error list or rate-limit store given by name; a route naming its function lost the function's error responses; `@relkit/testing` found no routes in a `routes` map; an event function naming its event, and a publisher listing its event by name, failed binding and registry validation; a task whose `id` is its word failed the executor's envelope check. Repository tests that read commerce now use its named exports and bind names through its generated manifest where they run without the application. `examples/schema-libraries` failed `test:examples` on the new deprecation warnings, so it was migrated the same way with `idFormat: "off"`. Checks: `relkit check` passes (warnings only for kept IDs), same IDs in migrated mode, `bun run test:examples` 70/70.
- **8.2, 2026-12-14.** Each template ran one `relkit migrate --write --accept-identity-change`; a second preview says "Nothing to migrate". Each sets `check: { deprecated: "error" }` with no `idFormat`. Changed IDs (in `evidence/report.md` and `.changeset/template-ids.md`): `tasks` task `orders.export-orders` and job `orders.export-orders-job` are both `orders.exportOrders` (the job file is folded into the task's `job` option, its name `exportOrders` kept); `api` functions `orders.create-order` and `orders.price-order` are `orders.createOrder` and `orders.priceOrder`. By hand: the `tasks` job ID set to the task's word before the run so the fold applies; tools moved from `asTool` to `defineTool` naming their function; the agent's `review` graph locals renamed so its export can be named; tests that call a tool or agent start the app (names resolve once it starts) and pass tools as `{ "hello.lookup": lookup }`. Bugs fixed, each with a test: rule `named-exports` rewrote importers to `{ word }` when the file kept its default export because the word was declared there; the client generator dropped a task's implicit job that its `job` option made public. `scripts/same-ids.ts compare` gained `--accept <file>`, a map of recorded old to new IDs (test `tests/unit/same-ids-accept.test.ts`); `tasks` passes with `tests/fixtures/same-ids/moved/tasks.json`, the other four with no accept file. `relkit add` now writes the name form: tools `defineTool({ target })`, agents list tool names and use `connection`, jobs, event functions and functions name their task, event and error (`context.fail`), routes are `defineRoutes` maps naming the function in either service form (so the full bundle writes its route again), auth variables use `envVar` with its import, entry keys unquoted, and discovery reads `import { env }`. `relkit add email` already writes only the `default` entry, whose variables are unprefixed, so its `.env.example` was right.
  Checks: `relkit check`, tsc, template tests and Prettier pass in each template copy; `bun run test:generator` passes (snapshot of `add-acceptance` updated; tests that expected quoted `"default"` keys, the starter's `hello.greet` function ID or a refused list-service route now expect the new output); CLI typecheck, migration and scaffolding tests pass; `apps/docs` `generate` rerun, so the template snippets are current. Docs prose around those snippets was not reviewed.
- **8.3, 2026-12-14.** `tests/core-app` took one `relkit migrate --write` without `--accept-identity-change`, because its tests read no stored ID. A second preview says "Nothing to migrate". It sets `check: { deprecated: "error", idFormat: "warn" }`, so the kept dotted ID `notifications.order-placed` (its deliveries are keyed by it) stays a warning. By hand: `session` and `review` were renamed to free their export names, and `documents.delete` became `documents.deleteDocument`, since `delete` is reserved (a function ID moves freely). `tools/test-application.mjs` writes the new forms. Six compiler fixtures were moved and 18 `deprecated-<form>` fixtures added, one per form; `tests/compiler/deprecated-forms.test.ts` asserts each one's code. The mapping and the fixtures kept in the earlier form, with reasons, are in `evidence/report.md` ("8.3 fixtures per deprecated form"). In `valid-full`, the agent and tool lost their dotted IDs and are now `orders.orderSupport` and `orders.lookupOrder`, so `packages/cli/product-runtime.test.ts` names the new agent trace and strips the list-form cache. Fixed along the way, each with a test:
  - The `named-exports` rule wrote `export const delete`. It now keeps a reserved word's export and says to rename it.
  - `defineTask` rejected list-form dependencies. It now copies them, and rejects lists mixed with maps.
  - `RELKIT_ID_FORMAT` said nothing durable was keyed by an event function's ID. It now names its stored deliveries.
  - Convention diagnostics printed the one-word `id`, and `relkit check` never passed the export name, so `RELKIT_EXPORT_NAME` never fired from the check. Both now use the stored ID and the export name, in the check and in the fixture runner.
  - `defineEventFunction` required `id`. It is now optional like the other kinds.

  Left: the `RELKIT_EXPORT_DEFAULT` suggestion still proposes a reserved word, such as `export const delete`. Checks: `bun run test:compiler` (530 pass), `bun run test:types` (278 pass, plus the fixture scripts and editor assertions), codemods 126, `product-runtime.test.ts`, `tests/unit/core-selection` and `ci-scope`, and core-app check, tsc and `tools/test-application.mjs`. Not run: the core-app runtime suites, which need Postgres, Redis and S3.

- **8.4, 2026-12-14.** The thirteen skill references are generated from docs pages (`apps/docs/data/derived-outputs.json`), so each older form in them was fixed at its source and regenerated. Mapped sections now include name-form examples under `apps/docs/examples/names` (export job and task, a new `nightly-export.job.ts`, `not-found.error.ts` with the one-word `id` errors need, a raw export route without `id`), and the agent, event, error, retry and job-testing examples moved to named exports and names; `names-registry.d.ts` gained the names they use. The events pages keep the stored ID `orders.created` through `id: "created"`, so no page or image that names it moves. The context page's "Maps of imports" section left the skill mapping; the page keeps it for 8.5. Stale lines removed: the templates "still write" `defineRoute` and `resourceProviders`, commerce's `env as binding` (four pages), `.asTool()` scaffolding, the channel `profile` option (now `connection`). `examples/auth` and `examples/data-model` took `relkit migrate --write`; by hand, auth's `session` handler local was renamed so the export can be named. Data-model function IDs change spelling only (`users.register-member` is `users.registerMember`). `SKILL.md` and `AGENTS.md` now state named exports, references by name, `defineRoutes`, `context.fail`, provider categories, `connection`, `envVar` and check levels; an import across services still goes through `service.ts`. `use-effect`, `relkit-docs`, `relkit-deploy` and the traits hold no RelKit authoring form. Pattern list and counts (564 before, 0 after) in `evidence/report.md` ("8.4 skill sweep"). Checks: `sync-app-skill.ts --check`, `agent-skills.ts`, Prettier on `AGENTS.md`, apps/docs `tsc`, `generate:check`, `check:jsdoc`, `check:inline-code`, `bun run test:docs` (305 pass, after `auth-learning` was updated to `envVar` and inventory line counts rewritten), `relkit check`, typecheck and tests of both migrated examples, guidance test of `phase0`.

- **8.5, 2026-12-14.** Release records (older upgrade guides, changelog pages, the launch blog post) keep their release's forms; the sweep in `evidence/report.md` ("8.5 docs sweep") leaves them out. Kept durable IDs (commerce task, job, cache, agent, error, persistence) and LangChain-native tools are allowed. `context.database`: code and D3 agree. A function with no `dependencies`, or with maps, still gets `context.database`, `constants` and `prompts`; once any kind is a list, only what is listed. No product change. The docs apps `export-orders`, `order-status`, `migrate` and `orders-e2e` were moved with `relkit migrate --accept-identity-change`; each got its own `tsconfig.json` and `names-registry.d.ts`, because `Relkit.Names` is global per program and their names collide. `check:example-apps` typechecks them, and `test` runs `relkit check` on `migrate` and `orders-e2e` first, since name-form tests read the generated manifest. The migrate guide's Hono app moved to `src/platform/legacy`, and its catch-all is a raw `GET` entry: `ALL` is reserved for Better Auth and the old route never passed `relkit check`. `@relkit/testing` now loads raw entries under any method and matches errors listed by name.
- **8.6, 2026-12-14.** Each deprecation changeset names its code and rule; `names-service-lists.md` also states the one-word `id` on a named export and which kinds keep their stored ID (D1). New: `testing-route-maps.md` (`@relkit/testing`) and `name-form-examples.md` (README and JSDoc examples in `@relkit/better-auth`, `mongodb`, `mysql`, `otlp`, `sentry`). `@relkit/postgres`, `redis` and `s3` changed only tests, which `.changeset/README.md` lets merge without a changeset.
- **8.7, 2026-12-14.** Same IDs on a rebuilt CLI. Unedited mode: the five template copies and the commerce copy taken before the phase each pass `relkit check` and compare 0. Migrated mode: fresh copies of the migrated commerce and the five migrated templates each pass `relkit check` and compare 0. tasks passes with `--accept tests/fixtures/same-ids/moved/tasks.json`, the IDs 8.2 recorded. api needs no accept list: its two moved function IDs change spelling only, which migrated mode allows.
- **8.8, 2026-12-14.** Fixed from the phase 8 review. A task's stored ID (`getDescriptorIdentity`), not its authored `id`, is now the task context's `ownerId`, the invocation target (`task.<stored ID>`), `taskLifecycle.taskId` (the envelope's, which the envelope check matched) and the failure-hook log field; a dotted 1.x `id` gives the same values as before. Running a list-form task through the executor also needed two engine fixes: the invocation's second `createContext` resolves a list entry naming the owner's own service from the stored ID (`listOwnerId`, from `taskMetadata.taskId`, since a task target's ID is `task.<stored ID>`; edges keep that `from`), and the list form keys the base context's already nested clients by full name too (`listSources` in `context.ts`). `EventFunctionTrigger.event.id` is the event's literal stored ID when named by it and `string` when named by name. `@relkit/testing` and the CLI scaffolds import `nameOfStoredId` from `relkit/contracts` (copies removed). Task error lists are unique by name, so `[notFound, "orders.notFound"]` is refused. `eval` and `arguments` are reserved words. Rule `named-exports` takes an options object, removes a trailing `export default x;` in its own helper, reads `\r\n`, and lost its double blank line; Prettier fixed three other files. New tests: `packages/relkit/tests/engine/task-stored-id.test.ts` (own-service list task through the executor, target and lifecycle IDs, 1.x dotted task, envelope check with the stored ID and the word), `tests/types/registry-names/event-trigger.ts`, a `copyErrors` case, a CRLF codemod case, `packages/cli/tests/rename/reserved-words.test.ts`. Verified: relkit typecheck, engine 192, events 98, jobs 191; CLI typecheck, codemods 127, rename 20, scaffolding 12 + 15; testing typecheck, http 16; `test:types` 278; compiler 530; file size; konsistent; Prettier; build; a linked copy of the `tasks` template passes `relkit check`, tsc and its test. `check_traits` skipped (broken). `materializeTaskContextEffect` stays over the 49-line body limit, as before.
- **8.8, 2026-12-14.** The Effect reviewer found two must-fix items: tasks still used their authored `id` at runtime instead of the stored ID, and a Prettier failure. It also found eight smaller ones. All ten are fixed. On re-reading the new diff, it passed the phase and found that 1.x map-form contexts are unchanged. It noted that `materializeTaskContextEffect` can now fail with `DescriptorIdentityError`, which `defineTask` already makes impossible.
- **9.2, 2026-12-14.** `add-payload-content-service` and `fast-start-and-build` are open, so no `content` scaffold exists to change. No requirement is touched by two changes (`cli-scaffolding`, `compiler-graph` and `http-runtime` are shared by capability only); `openspec validate` passes `--strict` for all three. `add-payload-content-service` has no notes convention, so it is not edited; what its owner has to adopt (named exports and one descriptor per file, no dotted `id`, list service, route map of names, `envVar.secret()`, no function-context claim of a closed interface) is in `evidence/report.md` under "9.2 open changes".
- **9.3, 2026-12-14.** Unedited commerce and the five templates, archived from `5a8f84da6` (same files as the merge base `62c9132a0`) and linked to the rebuilt workspace packages: `relkit check` exits 0 with warnings only in all six, `tsc --noEmit` passes, the tests pass (17, 2, 6, 6, 4, 1), `relkit dev` serves a route with no deprecation printed, and the same-ID check shows no difference. Warning counts per code are in `evidence/report.md` ("9.3 unedited applications"). The tests print `RELKIT_DEPRECATED_TEST_PROVIDERS` from `createTestApplication`, as 5.11 defines. No product change.
- **9.4, 2026-12-14.** Not ticked: `test:packages` fails. check, typecheck, konsistent validate, test:types (278), test:compiler (531 + 175), test:editor (278), test:generator (214), test:examples and test:docs (305) pass. Fixed on the way: the inspector load fixture, six CLI tests that asserted 1.x output, a stray `.relkit` in the tasks template, a stale generated API page, and one product bug: a `defineRoutes` entry held in a variable kept an unbound route ID (`normalize-source-identities.ts`, regression test in `tests/compiler/route-map.test.ts`). The rest of `test:packages` was test tooling, fixed in `scripts/test-packages.ts`. It passed bare file names to `bun test`, which Bun reads as a filter, so it opened one descriptor per directory in the checkout and child processes ran out of pipes (49 tests in 26 files). Files that call `mock.module` now run in their own process, since #258's `loaded-modules` test leaked its mocks. `build-server-job-clients` got the `emailSources`/`pdfSources` stubs it lacked since #258. Details in `evidence/report.md` ("9.4 suites").
- **9.6, 2026-12-14.** The trait explain-surprises-not-statements flags file overviews and TSDoc, which the use-effect skill (`references/code-style-and-layout.md`) requires. By the AGENTS.md order the skill wins, so headers and TSDoc stay, and only narrating or stale inline comments were removed. prefer-effect-array-helpers and give-each-step-one-job findings that match established RelKit code were left. The check ran through a fresh `traits mcp` process, because the session's MCP server had the old `traits.ts` cached.
- **9.5, 2026-12-14.** A 1.2.0 api project's own test failed after `migrate --write`. It called `invokeFunction` without `clients` on a function whose map-form dependency had run inline, and the dependency became a name with nothing to run it. Per D16, `dependencies-by-name` now rewrites such a call to pass an invoker client (`(input) => invokeFunction(priceOrder, input)`), since the function client treats a descriptor as a declaration. It lists the call instead when the function has other dependencies, because adding `clients` would turn off the default fakes. A standalone list-form dependency with no client fails with `RELKIT_DEPENDENCY_NOT_CONFIGURED` instead of an unexpected defect.
