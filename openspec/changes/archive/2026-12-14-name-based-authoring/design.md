# Design

## Context

See `proposal.md` for the motivation. This design follows the owner's plan, revision 10 (13 December
2026). Facts from `main` at `62c9132` that shape it:

- **IDs.** `packages/cli/src/compiler/discovery/source-id.ts` derives an ID from the service hierarchy
  and the export: a default export uses the file stem, a named export uses its binding, both in
  kebab-case, so `export default` in `get-order.function.ts` and `export const getOrder` both give
  `orders.get-order`. An explicit `id` is taken as written. Errors, events, buckets, caches, channels
  and tasks require one. `STABLE_ID_PATTERN` accepts camelCase; `RELKIT_CONVENTION_ID_STYLE` warns on it.
- **Exports.** All 48 descriptor files of commerce use `export default`. `RELKIT_CONVENTION_EXPORT`
  warns today when a descriptor file has *no* default export. A default export in `route.ts` already
  fails compilation.
- **Route IDs** come from the method and path (`route.get.orders.by-order-id`), not from the target.
- **Client paths.** `packages/relkit/src/contracts/client-api.ts` camel-cases each ID segment.
- **Registries.** `.relkit/generated/context-registry.d.ts` maps IDs to
  `typeof import("<file>.js")["<export>"]` for most kinds. Functions, tools, errors, constants and
  prompts are missing.
- **Dependencies.** Maps of imported descriptors; context keys are the local names. `database`, `auth`,
  `constants` and `prompts` are ambient.
- **Tools.** `defineTool({ id, target, description, sideEffect, approval })` exists with an imported
  function as `target`; `fn.asTool` is the common form.
- **Errors.** A handler returns or throws an instance, or calls the `fail` helper of
  `relkit/functions`.
- **Jobs.** TJ-044 requires a declared camelCase `name`, unique across the application.
- **Configuration.** `database`, `cache`, `storage` and `providers` are each a map of entries.
  `providers` is one flat map: the capability of the adapter (`job`, `model`, `email`), not the key,
  says what an entry serves. An entry of `database`, `cache` or `storage` already reads
  `<KEY>_<VARIABLE>` and then `<VARIABLE>`; an entry of `providers` reads its own variable
  (`RESEND_API_KEY`, `INNGEST_EVENT_KEY`, …) whatever its key, and two entries of one adapter without
  options fail the check.
- **Selection.** A feature uses the entry its `connection` names, else the entry `default` of its
  kind, else the only one (`application-configuration`, "One selection rule"). Commerce relies on it:
  its `cache` has `default` and three other entries. Entry keys are the names data is stored under.
- **Jobs.** A job's `connection` names a job service of `providers` or a Postgres entry of `database`.
  The two may not share a key (`RELKIT_APP_ENTRY_NAME_CONFLICT`), and the only job service runs every
  job that names no connection.
- **Agents.** `defineAgent` selects its model with `model` (an entry of `providers`, optionally
  `entry:model`) and its state store with `state` (an entry of `cache`). `defineGraph` of
  `@relkit/langchain` names its state store with `connection`.
- **Invented keys.** An entry key such as `agent-workspace` is valid today. Commerce's channel
  declares the event `"status.changed"`; its schedule ID is `dailyCleanup`.
- **Checks.** `AppCheckConfig` has one key, the boolean `unusedErrors`.
- **Tests.** `createTestApplication` has `resourceProviders: "configured" | "fake"` and a `providers`
  option keyed by capability.
- **Channels.** `client.authorize(params, context)` has an untyped context; a channel has no
  `dependencies`.
- **Graph nodes.** `defineGraphNode({ id: "review" })` inside an agent file is local to that agent. It
  is not a service-level descriptor.

**Constraints:**

- The stability policy: an incompatible Core change ships only in a major. Everything here is additive,
  and no stored ID of an application that is not edited may move.
- `defineFunction`, `defineTask` and `defineRoute` are each one call signature (`public-authoring`).
- No export path with an `internal` segment (`package-distribution`).
- A test start fails rather than substituting a provider silently.
- TJ-044 and TJ-045: a job's `name` and its durable ID are separate and stay so.
- The published reload and check-memory budgets, and the start and build budgets of
  `fast-start-and-build`.
- Application descriptors use plain TypeScript and public RelKit APIs, without Effect imports.

## Goals / Non-Goals

**Goals:**

- One name per descriptor, taken from where it lives, used the same way everywhere.
- No descriptor file imports another descriptor.
- Every call a handler, middleware, raw route or channel guard makes can be in the graph.
- An application that changes nothing keeps compiling, running and routing exactly as before, and a
  migrated one keeps every ID that data, routing or a public error code is keyed by.

**Non-Goals:**

- Removing anything. No 2.0 is planned by this change.
- Moving a stored ID without an edit by the developer.
- Flat global IDs. Structure gives uniqueness.
- A second property beside `dependencies` (`uses` is gone).
- An ID lock file.
- Making middleware or guards run as the caller's session.
- Changing job names in the browser client.
- Changing how `database`, `cache` and `storage` entries read their variables; they are prefixed
  already.
- Renaming the `state` option of an agent.

## Decisions

### D1. Name, word and stored ID

- **Name:** `<service>.<word>`. The service is the service folder. The word is the `id` when one is
  declared, otherwise the file name without its kind suffix, in camelCase.
- **`id`:** optional on every kind; one camelCase word. RelKit adds the service.
- **Stored ID:** `<service>.<word>`, as the owner's plan says. The stored ID is the name:
  `functions/create-order.function.ts` in `orders` stores `orders.createOrder`.

**What switches a service to this rule.** Today `create-order.function.ts` stores
`orders.create-order`, and the policy forbids moving the stored ID of an application that is not
edited. So the rule applies per service: a service is in the **name form** when `service.ts` exports it
by name and it declares no member map. In any other service every ID is derived and read exactly as
today (member key, binding or file stem, kebab-case, an `id` as written). An application that was not
edited has no name-form service, so nothing in it moves. This also settles the plan's question about
one-word IDs: `id: "review"` in an earlier service stays the literal `review`, and the
`defineGraphNode` IDs the plan names (`review`, `load-inventory`) are local to their agent and are not
touched in either form.

**What moves when a service is migrated.** `relkit migrate` converts a service as a whole. The words do
not change, only the spelling of the stored ID, and only where nothing is keyed by it:

| Kind | On migration | Why |
| --- | --- | --- |
| Function, constants, prompt, email, PDF | Stored ID becomes the name: `orders.create-order` → `orders.createOrder`. The preview lists each one | Nothing durable is keyed by it. Route IDs come from method and path; client paths are camelCase already |
| Task, job, event, event function, cache, bucket, channel, error, agent, tool | Keeps its stored ID. A one-word ID (`orders.prices`) becomes the word or no `id`; a longer one (`orders.rate-limits`) keeps its dotted `id` and is listed | Runs, schedules, cache entries, objects, subscriptions, threads, recorded tool calls and public error codes are keyed by it |

Task 1.6 lists what reads each kind's stored ID. If it finds data or a public contract keyed by a kind
in the first row, that kind moves to the second row, by rule, and the finding is recorded under
"Decided". If it finds that OpenAPI operation IDs follow function IDs, the preview and the upgrade
guide say so, because generated API clients see them.

A dotted `id` that is kept is reported as `RELKIT_ID_FORMAT`. Its text says whether the word gives the
same stored ID; where it does not, it says what is keyed by the old ID and names
`relkit migrate --accept-identity-change`, which moves such IDs to their words. `relkit rename` cannot
do it: the name is the same before and after. Its name is the stored ID with each segment in
camelCase, so `orders.rate-limits` is still written `"orders.rateLimits"` everywhere.

*Alternative:* keep today's spelling for every stored ID and make only the name camelCase. No ID would
move at all. Rejected by the owner (13 December 2026): the stored ID should be the name.

### D2. Named exports

One descriptor per file, exported under its word. `service.ts` exports the service's name, `route.ts`
exports `routes`, `src/platform/env.ts` exports `env`. `relkit.config.ts` keeps `export default`, and so
do email and PDF templates, which are components and not descriptors. Entities keep their PascalCase
export.

- `RELKIT_EXPORT_DEFAULT`: a descriptor file uses a default export. Works; deprecation class.
- `RELKIT_EXPORT_NAME`: the export's name is not the word. Works; deprecation class. In an earlier
  service the binding still decides the ID, as today.
- `RELKIT_CONVENTION_EXPORT` ("no default export") is retired: it asks for the opposite.

### D3. One signature, two dependency forms

```ts
dependencies: { cache: { prices } }            // earlier: context.cache.prices
dependencies: { cache: ["orders.prices"] }     // now: context.cache.orders.prices
```

`dependencies` is typed as a union of the two forms and `context` follows the form used, inside the one
call signature the specification requires. The forms are not mixed in one object. `defineTask`,
`defineEventFunction`, `defineMiddleware`, a raw route entry and `defineChannel` use the same list type.

In the list form nothing is ambient except `auth`, `env`, `log`, `trace`, `time`, `signal` and
`invocation`. The default database is `databases: ["database"]`, read at `context.database`; another
database service is `context.databases.<name>`.

Task 1.2 proves on the real types that both forms keep the two guarantees of `public-authoring` (one
error on the wrong value; dependency kinds suggested). If they cannot both hold: the list form keeps
them and the earlier, deprecated form loses the suggestions, recorded as a delta to that requirement.
If the list form cannot keep them either, the work does not stop: the list form keeps the one error on a
wrong value, which a type error must not lose, and gives up only the guarantee the types cannot carry,
recorded as a delta to that requirement. The phase report states it, and the owner judges at the pull
request whether that is accepted for 1.x or the form waits for 2.0. Since nothing is removed, the
earlier form keeps working either way.
There is no second property.

### D4. Registries

`context-registry.d.ts` gains a `Relkit.Names` namespace: one sorted interface per kind keyed by name,
each entry `typeof import("<file>.js")["<export>"]`, plus `PublicFunctions`. The ID-keyed interfaces
stay; `connection`, `TemplateProps<"id">` and event strings read them. Task 1.4 measures the cost at
100 and 500 functions against the published budgets.

`RELKIT_NAME_COLLISION`: two IDs of one kind with one name. Neither gets a `Names` entry; both keep
working by ID. Its level is `check.nameCollision`, a warning by default, because two such IDs are valid
today.

### D5. Whole-service entries

A name with no dot in a dependency list is a service: `functions: ["billing"]`. It gives what the
declaring descriptor could list one by one: the listed members of another service, every other member
of its own. The graph gets an edge to every member it gives.

Consequence, by design: cycles are computed on those edges, so two functions that each take the other's
whole service are a cycle. The diagnostic says to name the functions each one calls.

### D6. Visibility is a check, not a type

Types cannot know which file is asking, so the name unions hold every descriptor of a kind. Privacy is
`RELKIT_DEPENDENCY_PRIVATE` in `relkit check`. Route targets are typed by `PublicFunctions`, since a
route is outside every service.

### D7. Services as lists

```ts
export const orders = defineService({
  functions: ["orders.createOrder", "orders.getOrder"],
  tasks: ["orders.exportOrders"],
  jobs: ["orders.exportOrders"],
});
```

A list has no member key. What the key decided today:

1. **An ID-less function whose key differs from its file name.** The migration writes the key as the
   function's `id` and export name (`id: "fetchOrder"`), so its name and client path are the ones the
   key gave.
2. **Server paths of tasks, jobs and events** become the name. This happens when a service is
   converted; the migration rewrites the call sites it can resolve and lists the rest.
3. **The service object's members.** A list service exposes none; every place that used one has a
   name-based form.

One `defineService` call uses lists or maps, not both.

### D8. Routes

```ts
export const routes = defineRoutes({
  GET: "orders.getOrder",
  DELETE: { target: "orders.deleteOrder", successStatus: 202 },
  POST: {
    dependencies: { jobs: ["orders.exportOrders"] },
    handler: async (request, relkit) => /* relkit.jobs.orders.exportOrders.trigger(...) */,
  },
});
```

- Route IDs come from method and path, as today. A raw route's `id` becomes optional on the same rule.
  The migration keeps an explicit raw-route `id` that differs from the derived one.
- `ALL` takes a handler only.
- A raw handler gets `relkit` only when it declares dependencies.
- `defineRoute` and `defineServiceRoutes` stay and warn. A file has `routes` or named methods.
- `http.override(map)` is `http.input` with inference kept for the fields not named.

### D9. Middleware, raw routes and channels

`defineMiddleware(path, { dependencies, handler })`: the third argument gains the declared clients.
`defineChannel({ dependencies, client: { authorize } })`: `dependencies` is at the top level, and
`authorize(params, context)` is typed `{ request, auth }` plus the declared clients. The clients are
bound through the store `getRelkit()` reads and run as `system`. A guard runs per frame; the docs say
so beside the example.

`getRelkit()` is unchanged and not deprecated. `RELKIT_HANDLE_IN_HANDLER` (level `handleInHandler`,
default warn) covers function, task and event-function handlers. `RELKIT_HANDLE_UNDECLARED` (level
`handleOutsideStartup`, default off) covers middleware and raw routes.

### D10. The other references

| Place | Form | Accepts |
| --- | --- | --- |
| `defineJob({ task })` | `"orders.exportOrders"` | Task names |
| `defineTool({ target })` | `"orders.getOrder"` | Function names |
| `defineAgent({ tools })` | `["orders.lookupOrder"]` | Tool names |
| `rateLimit.store` | `"orders.rateLimits"` | Caches with a numeric value |
| `http.transform` | `"orders.normalizeId"` | Transform names |
| `errors` | `["orders.notFound"]` | Error names |
| `defineEventFunction({ event })` | `"orders.orderCreated"` | Event names; the stored ID keeps working and warns when it differs |

Each is a union with the earlier form in the same option.

### D11. Errors and cycles

`context.fail(name, data): never` throws the declared error; the public code is the stored ID.
Constructing an error descriptor (`return new orderNotFound(...)`, `throw`) and the `fail` helper keep
working and are deprecated.

`RELKIT_DEPENDENCY_CYCLE` is always an error for functions declared by name: a function that reaches
itself, a self entry included. A return type does not lift it. Only call edges between functions count;
an event publication is not a call. Task 1.3 checks whether a cycle can be written with the earlier
import form today; if it can, a cycle made only of earlier-form edges is a warning, so no working
application starts to fail.

### D12. Tasks and jobs

`defineTask({ …, job: { schedules, client, admission, connection } })` configures the implicit job
TJ-005 gives an unbound task, with the name and durable ID that job has today. The migration folds a job
file into its task only when the file's `name` and `id` equal the implicit job's.

A job without `name` takes its word, under every rule of TJ-044. `RELKIT_CONVENTION_NAME` warns when a
declared `name` differs from the word. The browser client keeps using `name`.

### D13. The handle

`RelkitHandle` nests caches, buckets, channels and agents by service and name. The ID-string keys stay,
typed `@deprecated`, reported by `relkit check`'s scan of application source; there is no run-time
warning on a property read.

### D14. Configuration

**Check levels.** `check: { <rule>: "off" | "warn" | "error" }`:

| Rule | Covers | Default |
| --- | --- | --- |
| `deprecated` | every `RELKIT_DEPRECATED_*`, `RELKIT_EXPORT_DEFAULT`, `RELKIT_EXPORT_NAME` | warn |
| `idFormat` | `RELKIT_ID_FORMAT` | follows `deprecated` |
| `nameCollision` | `RELKIT_NAME_COLLISION` | warn |
| `unusedErrors` | the existing unused-error check | off |
| `dependencyUnused` | `RELKIT_DEPENDENCY_UNUSED` | warn |
| `handleInHandler` | `RELKIT_HANDLE_IN_HANDLER` | warn |
| `handleOutsideStartup` | `RELKIT_HANDLE_UNDECLARED` | off |

`idFormat` is not in the plan's example. It exists so an application can be strict and still keep the
dotted IDs and the invented keys that data is keyed by (D1, D25). Commerce needs it. `unusedErrors: true` keeps working and is deprecated.

"New code: an error" cannot be decided by the compiler, which does not know what is new. It is done by
the templates: each sets `check.deprecated` to `"error"`, so a new project fails on an older form.

**Provider variables.** For an option an entry of `providers` leaves out, the adapter reads
`<KEY>_<VARIABLE>` and then `<VARIABLE>`, `<KEY>` being the entry's key, in a category or in the flat
map (D24). The category is not part of the prefix. The entry `default` reads `<VARIABLE>` only. An
option that names a variable wins. So `marketing: useSend()` reads `MARKETING_USESEND_API_KEY`, then
`USESEND_API_KEY`, and an application that was not edited still finds its key. This replaces the rule
that two entries of one adapter without options fail the check. Task 1.7 lists every adapter variable
and every place that lists required variables (the env contract, `relkit docker`, deployment output).

**`envVar`** is exported from `relkit/config` beside `env`; `env` warns.

### D15. Renames

`relkit rename <kind> <old> <new>` previews by default and applies with `--write`. The kind is needed
because a task and a job can share a name. It renames the file or the `id`, the export, and every
reference.

A rename changes the stored ID. For a function that moves its client path, which the preview lists. For
a task, job, event, event function, cache, bucket, channel or error the command refuses without
`--accept-identity-change` and prints what is keyed by the ID (TJ-045).

**A rename by hand.** Now that durable kinds may omit `id`, renaming `prices.cache.ts` in a file
manager changes a cache's stored ID silently. There is no lock file, so the guard is local: the check
compares with the last successful check on the machine and warns with `RELKIT_IDENTITY_MOVED` when a
durable descriptor with a derived ID is gone and one of the same kind and definition has appeared. It is
a warning and a heuristic; a fresh clone has nothing to compare with.

### D16. Tests

`createTestApplication(config, { fakes: "all", replace: { storage: { assets: fake } } })` and
`app.fakes.<key>.<entry>`. Under `providers` the path has the category, as the configuration does:
`app.fakes.providers.email.transactional` and `replace: { providers: { email: { marketing: fake } } }`.
An application that keeps the flat map is addressed as its configuration is written:
`app.fakes.providers.email`. `resourceProviders: "fake"` and the capability-keyed `providers` option
keep working and are deprecated.

`invokeFunction(fn, input, { clients })` takes its clients as the handler reads them. For a function in
the list form that is by service and name, `clients: { cache: { orders: { prices: fake } } }`; for the
map form it is the local key, as today. The rule `dependencies-by-name` rewrites the `clients` of the
tests it can resolve and lists the rest.

### D17. Deprecations and migrations

| Code | Form | Rule |
| --- | --- | --- |
| `RELKIT_EXPORT_DEFAULT`, `RELKIT_EXPORT_NAME` | `export default <descriptor>`; an export not named for its word | `named-exports` |
| `RELKIT_ID_FORMAT` | `id: "orders.rate-limits"` | `id-word` |
| `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS` | `dependencies` as maps of imports | `dependencies-by-name` |
| `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS` | `defineService` with maps | `service-name-lists` |
| `RELKIT_DEPRECATED_ROUTE_EXPORTS` | `defineRoute` exports, `defineServiceRoutes` | `route-map` |
| `RELKIT_DEPRECATED_REFERENCE_IMPORTS` | an imported task, tool target, tool list or transform; `asTool`; the rate-limit reference object | `references-by-name` |
| `RELKIT_DEPRECATED_ERROR_INSTANCES` | `new <error>(...)`, the `fail` helper | `context-fail` |
| `RELKIT_DEPRECATED_ENV_BUILDER` | `env` from `relkit/config` | `env-var` |
| `RELKIT_DEPRECATED_HANDLE_KEYS` | `relkit.cache["id"]` | `handle-paths` |
| `RELKIT_DEPRECATED_CHECK_BOOLEAN` | `check: { unusedErrors: true }` | `check-levels` |
| `RELKIT_DEPRECATED_TEST_PROVIDERS` | `resourceProviders: "fake"`, capability-keyed test providers | `test-fakes` |
| `RELKIT_DEPRECATED_AGENT_SUBPATHS` | per-file `relkit/agents/*` imports | `agents-adapter-import` |
| `RELKIT_DEPRECATED_PROVIDER_MAP` | `providers` as one flat map of entries | `provider-categories` |
| `RELKIT_DEPRECATED_AGENT_MODEL` | a string `model` on `defineAgent` without `connection` | `agent-connection` |
| `RELKIT_ID_FORMAT` | a channel event key, schedule ID or entry key with `-`, `_` or `.` | `id-word`, as D25 limits it |
| none | a job file that only schedules an unbound task | `task-job` |

- A deprecated form is reported by `relkit check` and the editor, once per place, with its replacement
  and guide link. The running application prints nothing for it.
- Every rule follows the table of D1: durable identities are kept, the others change in spelling only
  and are listed in the preview. `task-job` keeps names and durable IDs by D12. What a rule cannot
  rewrite is listed with file and line.
- Channel `dependencies` under `client` is in the plan's list and not in this table: it never shipped
  (`ChannelClientPolicy` has `public` and `authorize` only), so there is nothing to deprecate.
- The guide is `apps/docs/content/guides/upgrade/` for the minor that ships this change.
  `bun scripts/breaking-migrations.ts` checks each rule's anchor.

### D18. The same-ID check

A script lists, for an application, its stored IDs by kind, route IDs, OpenAPI document, client contract,
job names and durable IDs, the entry keys of `database`, `cache`, `storage` and `providers` with the
entry each feature resolves to, channel event keys and schedule IDs. Task 1.8 records that list for commerce and the five templates as they are
today. Every phase ends by running it, in two modes:

- **Unedited:** copies of the samples as they were, built with the branch. Nothing may differ.
- **Migrated:** the samples after `relkit migrate`. Every ID of the second row of D1's table, every route
  ID, client path, job name and error code is the same, every feature resolves to the entry it resolved
  to before, and schedule IDs are the same. An ID of the first row differs only in
  spelling: its camelCase form equals the new one.

Any other difference fails the phase.

### D19. Editor plugin

Definition for every string typed from `Relkit.Names`; rename through the reference finder of
`relkit rename`, refused for durable kinds; reference edits on a descriptor file rename; a note on an
unknown name when the registry is older than a descriptor file. Every error is the compiler's own, so
the plugin stays optional.

### D20. Export map

`relkit/agents/adapter` re-exports what the per-file agent paths export that only the LangChain and AI
SDK integrations import. The old paths re-export from it with `@deprecated`. Paths nothing imports are
marked deprecated; none is removed.

### D21. Naming conventions

File names stay kebab-case with the kind as a suffix. The kind is never part of the word.

| Kind | Name | Form |
| --- | --- | --- |
| Service | `orders` | Plural noun; the folder |
| Function, task, tool | `orders.createOrder` | Verb, then noun |
| Event | `orders.orderCreated` | Noun, then past tense |
| Event function | `orders.sendReceipt` | What it does |
| Job | `orders.exportOrders`, `orders.nightlyExport` | The task's word; a second job says when or why |
| Cache, bucket, channel, constants | `orders.prices` | Plural noun |
| Error | `orders.notFound` | The condition, without "Error" |
| Agent, prompt | `orders.support` | The role |
| Email, PDF | `orders.receipt` | The document |

`RELKIT_CONVENTION_NAME` checks two things: the word does not end with its kind, and a job's `name`
equals its word. Verb and tense are documentation.

Where the plan's examples shorten a word (`cleanup-orders.task.ts` with the ID `orders.cleanup`, the
agent `orders.order-support` shown as `orders.support`), that is a rename. `relkit migrate` keeps the
stored ID instead: `id: "cleanup"`, and `relkit.agents.orders.orderSupport`.

### D23. Skills

The `relkit` skill (`.agents/skills/relkit/SKILL.md` and its thirteen reference files) teaches agents the
forms this change deprecates, and `scripts/sync-app-skill.ts` copies it into the five templates. Each
phase updates the reference files for what it adds, in the same task as its docs, and syncs the copies,
so the skill never describes an API the branch does not have. Phase 8 sweeps every skill under
`.agents/skills` and every trait under `.agents/traits` for an older form. Checks:
`bun run scripts/sync-app-skill.ts --check` and `bun run scripts/agent-skills.ts`.

### D22. Effect rules and the reviewer

As in `fast-start-and-build` D17: the `use-effect` skill on every code task, the traits check on every
changed TypeScript file, and the `effect-reviewer` agent passing each phase's diff. If that agent does
not exist when this change starts, task 1.1 creates it. Public authoring APIs stay plain TypeScript.

### D24. Provider categories and `connection`

```ts
providers: {
  ai: { smart: langchainModel({ … }), fast: langchainModel({ … }) },
  jobs: { inngest: inngest() },
  email: { transactional: resend(), marketing: useSend() },
}
```

- **Categories.** `providers` has three categories, `ai`, `jobs` and `email`, for the capabilities
  `model`, `job` and `email`. Each is `{ entryName: adapter }`, like `database`, `cache` and `storage`.
  An adapter in another category is a type error, and `RELKIT_PROVIDER_CATEGORY`, an error, in
  `relkit check`.
- **The flat map** keeps working: a key of `providers` whose value is an adapter is an entry of the
  flat form, served by its adapter's capability as today, whatever the key (`email: resend()` is an
  entry, not a category). It is reported as `RELKIT_DEPRECATED_PROVIDER_MAP`. One `providers` object
  uses one form.
- **Stored names.** An entry's key is still its profile name for its capability, in either form, so
  data written under a name is read under it.
- **`connection`.** A feature names its entry with `connection`. A feature that names none uses the
  entry `default` that can serve it, else the only entry that can. With two or more and no `default`,
  the check fails with `RELKIT_CONNECTION_REQUIRED` and lists the names. This is today's rule, kept by
  the owner's decision: the plan's revision 10 lists the default pick as a deprecated form, and it is
  not one. Nothing is reported for it and no rule rewrites it. The rule is the same for `database`,
  `cache`, `storage` and every category of `providers` (O1).
- **Jobs.** A job's `connection` still names a job service or a Postgres entry, the two still may
  not share a key, and the only job service still runs every job that names none. That answers the
  plan's O2: the clash is `RELKIT_APP_ENTRY_NAME_CONFLICT` today.
- **Agents.** `defineAgent({ connection })` names the agent's `providers.ai` entry, as a bare entry
  name. The entry's adapter binds the model (`aiSdkModel({ model: "openai/gpt-5" })`). Beside
  `connection`, `model` is optional and only an override: a model name that replaces the one the entry
  binds, on the entry's provider (`connection: "smart", model: "gpt-5-mini"`). A string `model`
  without `connection` is the earlier selector (`"smart"`, `"smart:gpt-5-mini"`); it keeps working
  and is reported as `RELKIT_DEPRECATED_AGENT_MODEL`. A model object or factory given to `defineAgent`
  of `@relkit/langchain` is unchanged and not reported, and `connection` beside one is a type error.
  `state` keeps naming the `cache` entry, and `defineGraph` keeps naming it with `connection` (O3, decided).

### D25. Invented keys

Entry keys, channel event keys and schedule IDs are camelCase. `RELKIT_ID_FORMAT` reports one that has
`-`, `_` or `.`, at the level of `check.idFormat`, and the key keeps working as written.

What `relkit migrate` does with a key that is not camelCase follows D1: a key that data, routing or a
client is keyed by is kept and listed. The rule `provider-categories` moves a flat `providers` entry into
its category under the key it has (`email: resend()` becomes `email: { email: resend() }`), so its stored
name, its `connection` values and its prefixed variables stay. A shorter key is the owner's edit.

| Key | Keyed by it | On migration |
| --- | --- | --- |
| Entry key of `database`, `cache`, `storage`, `providers` | stored profile names, prefixed variables, every `connection` | Kept and listed |
| Schedule ID | the schedule's durable routing | Kept and listed |
| Channel event key | the generated client registry and contract, the frames a subscribed browser receives, replay | Kept and listed; `--accept-identity-change` writes the camelCase key |

## Risks / Trade-offs

- [The real `defineFunction` types cannot carry both forms] → Task 1.2 tests it first; D3 names the
  rule and the fallback, so the work never stops on it.
- [A durable descriptor without `id` is renamed by hand] → `RELKIT_IDENTITY_MOVED` (D15), the docs, and
  `relkit rename` as the supported path. A fresh clone is not covered.
- [A function's stored ID changes when its service is migrated] → Only in spelling, listed in the
  preview and the guide; task 1.6 lists who reads it and moves a kind to "kept" if data is keyed by it.
- [A migrated application still has dotted IDs on durable kinds] → `idFormat: "warn"`; they move with
  `relkit migrate --accept-identity-change`.
- [An application already exports a service by name without member maps] → It would read as the name
  form. Task 1.5 searches the samples, the fixtures and the owner's linked application for it; the
  changelog names it.
- [Whole-service entries make cycles that no call makes] → The diagnostic says to name the functions.
- [The larger registry slows `relkit check` or the editor] → Task 1.4 measures; the gate repeats the
  benchmark.
- [A prefixed variable is set by accident and wins] → Only for an entry whose key matches; the
  variable listing names what each entry reads.
- [`databases: ["database"]` in nearly every function] → It is the declaration the graph was missing;
  the migration adds it; scaffolds write it.
- [Two ways to write everything for the rest of 1.x] → Docs, scaffolds and samples show one; strict
  mode enforces one.
- [`add-payload-content-service` edits the same scaffold catalog] → Reconciled in the gate.
- [An application's entry key is `ai`, `jobs` or `email`, as commerce's `email: resend()` is] → The
  value decides the form: an adapter is a flat entry, a map is a category (D24).
- [A category move changes which entry a feature gets] → The same-ID check compares the entry every
  feature resolves to, before and after (D18).
- [A renamed channel event key is not heard by a connected browser] → The migration keeps the key and
  renames it only with `--accept-identity-change`; task 1.10 lists what is keyed by it (D25).

## Migration Plan

1. Upgrade. Nothing has to change; `relkit check` lists warnings.
2. `relkit migrate` previews the rewrites; `relkit migrate --write` applies them.
3. `relkit check`, the project's type-check and a fresh `relkit dev --prepare`.
4. Optionally set `check: { deprecated: "error" }`.

Rollback is the version-control revert of step 2; no data is touched by any rule.

## Open Questions

- The export paths that nothing imports. Found by task 7.1; it changes only which paths get a
  deprecation note.
- **O1** (plan). Does "connection required with two or more entries" also apply to `database`,
  `cache` and `storage`? Decided by the owner: one rule everywhere, and it is today's. A feature that
  names no `connection` uses the entry `default` (D24).
- **O2** (plan). A task's `connection` can be a `jobs` entry or a `database` entry. The plan
  recommends unique names across the two. That is the rule today (`RELKIT_APP_ENTRY_NAME_CONFLICT`),
  and D24 keeps it. Decided by the owner: a job that names no connection, beside one job service and
  one Postgres entry, keeps going to the job service.
- **O3** (plan). An agent has `connection` (its model) and `state` (a `cache` entry). The plan
  recommends keeping `state`, and D24 does. Decided by the owner: `defineGraph` keeps `connection` for
  that store.
- **O4** (plan). `cache` is singular beside `functions`, `buckets` and `channels`. The plan recommends
  leaving it; nothing here changes it.
