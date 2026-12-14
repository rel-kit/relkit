# Name-based authoring

## Why

A RelKit descriptor is referred to in three ways today: an imported value in `dependencies` and service
maps, its stored ID string on the runtime handle and in a few options, and a member key in
`defineService`. One function file imports every cache, event and function it uses, and a service file
imports every member to list it. Middleware, raw routes and channel guards cannot declare what they call,
so those calls reach `getRelkit()` and are missing from the graph. IDs are written twice, as a file name
and as a dotted string, and the two drift.

The owner's plan (revision 10, 13 December 2026) gives every descriptor one name, taken from where it
lives, and uses that name everywhere.

## What Changes

Nothing is removed, and no stored ID of an application that is not edited moves. Every earlier form
keeps working through 1.x with a coded deprecation that `relkit check` and the editor report, and
`relkit migrate` rewrites each one.

- **Names.** A descriptor's name is `<service>.<word>`: the service is the folder, the word is the file
  name in camelCase. `id` becomes optional on every kind and is one camelCase word. In a service written
  in the new form the stored ID is the name. A service in the earlier form keeps today's IDs. A dotted or
  hyphenated `id` is reported as `RELKIT_ID_FORMAT`.
- **Exports.** A descriptor file has one named export, named for its word. `relkit.config.ts` keeps its
  default export. A default-exported descriptor is reported as `RELKIT_EXPORT_DEFAULT`.
- **References by name.** Dependencies, service members, a job's task, a tool's `target`, an agent's
  tools, a rate limit's store, transforms, declared errors and route targets are strings typed by a
  generated registry of names. No descriptor file imports another descriptor.
- **Dependencies always declared.** `dependencies` is the only property, as lists of names, and the
  context is nested by service: `context.cache.orders.prices`. A service's name alone stands for every
  member the declaring descriptor may see. The default database is declared like everything else.
- **Middleware, raw routes and channels** accept `dependencies` and receive typed clients, so their
  calls are in the graph. `getRelkit()` stays.
- **Routes.** One `defineRoutes` map per file, exported as `routes`; an entry is a function's name, a
  `target` with options, or a `handler`. A raw route's `id` is optional and `ALL` is supported.
- **Errors.** `context.fail(name, data)` is the one way to raise a declared error.
- **Cycles.** A function that reaches itself through its declared functions fails the check.
- **Tasks and jobs.** A task can configure its implicit job with `job`. A job's `name` defaults to its
  word and stays what the browser client uses.
- **Runtime handle.** Caches, buckets, channels and agents are nested by service, like functions.
- **Small APIs.** `http.override`, `envVar`, and, for tests, `fakes: "all"` with `replace`.
- **Configuration.** `check` takes one level per rule. `providers` is grouped by category (`ai`,
  `jobs`, `email`), each a map of entries like `database`, `cache` and `storage`; an adapter in the
  wrong category is an error. A feature names its entry with `connection`; one that names none uses the
  entry `default`, or the only entry, as today. An agent
  names its model entry with `connection`, and `model` beside it only overrides the entry's model. An entry of `providers` reads its adapter's variables
  prefixed with the entry's key, and falls back to the unprefixed variable.
- **Invented keys.** Entry keys, channel event keys and schedule IDs are camelCase; another spelling
  keeps working and is reported as `RELKIT_ID_FORMAT`.
- **CLI.** `relkit rename <kind> <old> <new>`, scaffolds that write the new forms, and one
  `relkit migrate` rule per deprecated form.
- **Editor.** Go to definition and rename on names.
- **Export map.** `relkit/agents/adapter` replaces the per-file agent paths that only integrations use.

Every code change follows the `use-effect` skill and passes the traits check, and each phase ends with
the `effect-reviewer` agent and a check that an unedited application keeps the same IDs. The `relkit`
skill and its template copies are updated in each phase.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `public-authoring`: names, one-word IDs, named exports, references by name, declared dependencies,
  `context.fail`, the route map, middleware dependencies, `http.override`, `envVar`.
- `domain-services`: services as lists of names; what another service may depend on.
- `compiler-graph`: the registry of names, optional IDs for every kind, name collisions, edges from
  names, whole-service entries, dependency cycles, the new warnings, a moved durable identity.
- `function-runtime`: the context of the list form; `context.fail`; test clients by name.
- `runtime-handle`: every kind nested by service.
- `http-runtime`: clients for middleware and raw routes; a named rate-limit store.
- `task-runtime`: a job names its task; a job's default name; a task's `job` option; camelCase
  schedule IDs.
- `tools-agents`: a tool's `target` by name; an agent's tools by name; an agent's `connection`.
- `realtime`: a typed guard context and channel dependencies; camelCase event keys.
- `application-configuration`: one level per `check` rule; provider categories; the selection rule
  with a required `connection`; prefixed provider variables; camelCase entry keys.
- `provider-bindings`: test fakes and replacements by configuration key and category.
- `package-distribution`: the agent adapter subpath.
- `cli-scaffolding`: scaffolds, `relkit rename`, the migration rules.
- `typescript-compatibility`: the editor plugin follows and renames names.
- `release-stability`: forms deprecated in 1.x stay for the major.

## Impact

- **Code:** `packages/relkit` (descriptor factories, contracts, registries, runtime handle, routes,
  middleware, realtime, tools, agents, config, diagnostics), `packages/cli` (discovery, identity,
  context registry, checks, scaffolding, `rename`, migration rules, editor plugin), `packages/testing`,
  the Resend, useSend, SES, Inngest and Trigger integrations (prefixed variables, categories), the
  LangChain and AI SDK integrations (adapter subpath, the `ai` category).
- **Samples:** `examples/commerce`, the five templates and `tests/core-app` are migrated with
  `relkit migrate --write`. Their route IDs, client contracts and every ID that data or routing is keyed
  by do not change; the stored IDs of functions change in spelling only, to their names.
- **Docs:** every page that shows a descriptor, the upgrade guide for the release, the CLI reference,
  the diagnostics catalog, `AGENTS.md`, and the `relkit` skill (`SKILL.md` and thirteen reference files) with
  its copies in the five templates.
- **Compatibility:** additive. An application that is not edited compiles, runs and routes as before,
  with warnings.
- **Other changes:** `add-payload-content-service` edits the same scaffold catalog and is reconciled in
  the gate. `fast-start-and-build` sets the start and build budgets this change is held to.
