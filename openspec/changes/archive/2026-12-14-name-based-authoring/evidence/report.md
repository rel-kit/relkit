# Name-based authoring: report

## 8.2 Templates

Each template under `templates/default/v1` was migrated with one
`relkit migrate --write --accept-identity-change` run. A second preview says
"Nothing to migrate" for all five. Each `relkit.config.ts` sets
`check: { deprecated: "error" }` with no `idFormat`.

IDs that changed (a project created from a template is new and has no data):

| Template    | Kind     | Before                     | After                 |
| ----------- | -------- | -------------------------- | --------------------- |
| `tasks`     | task     | `orders.export-orders`     | `orders.exportOrders` |
| `tasks`     | job      | `orders.export-orders-job` | `orders.exportOrders` |
| `api`       | function | `orders.create-order`      | `orders.createOrder`  |
| `api`       | function | `orders.price-order`       | `orders.priceOrder`   |
| `minimal`   | none     |                            |                       |
| `agent`     | none     |                            |                       |
| `fullstack` | none     |                            |                       |

The `tasks` job file was folded into its task's `job` option (design D12), so
the task and its implicit public job share the ID; the job's name stays
`exportOrders`. The `api` function IDs are first-row kinds, which the migrated
mode of the same-ID check accepts in camelCase. The `tasks` moves are recorded
in `tests/fixtures/same-ids/moved/tasks.json` and passed with
`bun scripts/same-ids.ts compare tests/fixtures/same-ids/tasks.json <snapshot> --migrated --accept tests/fixtures/same-ids/moved/tasks.json`.
The other four pass `compare --migrated` with no accept file.

## 8.3 fixtures per deprecated form

Each earlier form keeps one compiler fixture, `tests/compiler/fixtures/deprecated-<form>`. The
fixture is written in the current form except for that one earlier form.
`tests/compiler/deprecated-forms.test.ts` runs `relkit check` on a linked copy of each fixture. It
asserts that the check passes and that the only deprecation code reported is the fixture's code.
The probe tests listed below test each form's wording and edge cases.

| Form                                   | Code                                    | Fixture                                  | Probe test                                                                                        |
| -------------------------------------- | --------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Default export                         | `RELKIT_EXPORT_DEFAULT`                 | `deprecated-default-export`              | `tests/compiler/named-exports.test.ts`                                                            |
| Export not named for its word          | `RELKIT_EXPORT_NAME`                    | `deprecated-export-name`                 | `tests/compiler/named-exports.test.ts`                                                            |
| Dotted kebab `id`                      | `RELKIT_ID_FORMAT`                      | `deprecated-id-format`                   | `tests/compiler/name-form-identities.test.ts`, `packages/cli/tests/compiler/check-levels.test.ts` |
| Kebab entry key                        | `RELKIT_ID_FORMAT`                      | `deprecated-key-format`                  | `tests/compiler/key-format.test.ts`                                                               |
| Imported descriptors in `dependencies` | `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS`  | `deprecated-dependency-imports`          | `tests/compiler/handler-checks.test.ts`                                                           |
| Service member maps                    | `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS` | `deprecated-service-member-maps`         | `packages/relkit/tests/diagnostics/deprecated.test.ts`                                            |
| `defineRoute` exports per method       | `RELKIT_DEPRECATED_ROUTE_EXPORTS`       | `deprecated-route-exports`               | `tests/compiler/route-reference-deprecations.test.ts`                                             |
| Imported descriptor as a reference     | `RELKIT_DEPRECATED_REFERENCE_IMPORTS`   | `deprecated-reference-imports`           | `tests/compiler/route-reference-deprecations.test.ts`                                             |
| `throw new` a declared error           | `RELKIT_DEPRECATED_ERROR_INSTANCES`     | `deprecated-error-instances`             | `tests/compiler/error-instance-checks.test.ts`                                                    |
| Event named by its stored ID           | `RELKIT_DEPRECATED_EVENT_ID`            | `deprecated-event-id`                    | `packages/relkit/tests/diagnostics/deprecated.test.ts`                                            |
| `env` builder                          | `RELKIT_DEPRECATED_ENV_BUILDER`         | `deprecated-env-builder`                 | `tests/compiler/env-handle-deprecations.test.ts`                                                  |
| Handle read by stored-ID key           | `RELKIT_DEPRECATED_HANDLE_KEYS`         | `deprecated-handle-keys`                 | `tests/compiler/env-handle-deprecations.test.ts`                                                  |
| Boolean `check` option                 | `RELKIT_DEPRECATED_CHECK_BOOLEAN`       | `deprecated-check-boolean`               | `packages/cli/tests/compiler/check-levels.test.ts`                                                |
| `resourceProviders` test option        | `RELKIT_DEPRECATED_TEST_PROVIDERS`      | `deprecated-test-providers` (at startup) | `packages/testing/tests/application/entry-fakes.test.ts`                                          |
| `relkit/agents/<adapter>` subpaths     | `RELKIT_DEPRECATED_AGENT_SUBPATHS`      | `deprecated-agent-subpaths`              | `tests/compiler/agent-subpath-deprecation.test.ts`                                                |
| `providers` map by name                | `RELKIT_DEPRECATED_PROVIDER_MAP`        | `deprecated-provider-map`                | `packages/cli/tests/check-provider-categories.test.ts`                                            |
| Agent `model` profile                  | `RELKIT_DEPRECATED_AGENT_MODEL`         | `deprecated-agent-model`                 | `tests/compiler/agent-model-deprecation.test.ts`                                                  |
| Job file that only schedules its task  | none (rule `task-job`)                  | `deprecated-job-file`                    | `packages/cli/tests/migration/codemods/task-job.test.ts`                                          |

There are 18 fixtures, all new. Before this task, no compiler fixture held any of these forms on
its own; they appeared only in probe tests or mixed together in `valid-*` fixtures.

`valid-full`, `warning-wrong-directory`, `warning-wrong-suffix`, `error-route-collision`,
`error-event-target` and `error-provider-profile` now use the new forms. Their diagnostic goldens
lost only `RELKIT_EXPORT_DEFAULT`, apart from positions. One ID changed: `error-event-target`'s
event function is now `orders.orderCreatedTrigger`. These fixtures keep their earlier form,
because that form is what they test:

- `valid-minimal`: about 25 CLI, testing and container tests write default-export files into it.
- `valid-inferred-identities`, `error-inferred-collision` and `error-ambiguous-id`: they test ID
  inference from default exports.
- `error-missing-error-id`: it tests inference for an unnamed error.
- `error-missing-target`: it uses a hand-made target object.
- `error-duplicate-id`: its ID word, `function`, is a reserved word, so it cannot be a named
  export.

## 8.4 skill sweep

One search per deprecated form, over `.agents/skills/relkit` and its five copies under
`templates/default/v1/<template>/.agents/skills/relkit`, in Markdown and TypeScript. The script
counts a `defineAgent` call with a string `model` and no `connection` by reading the whole call.
`export default defineApp` is not a hit: `relkit.config.ts` keeps its default export (design D2).
"Before" is the skill at the change's base commit `5a8f84da6`; "After" is the working tree once
this task's edits were done.

| Form                                | Pattern                                                                                      | Before | After |
| ----------------------------------- | -------------------------------------------------------------------------------------------- | ------ | ----- |
| default-export (descriptor)         | `export default (?!defineApp)(define\w+(\|[a-z]\w*;)`                                        | 126    | 0     |
| export const METHOD (route)         | `export const (GET\|POST\|PUT\|PATCH\|DELETE\|HEAD\|OPTIONS\|ALL)`                           | 36     | 0     |
| defineRoute / defineServiceRoutes   | `defineRoute(\|defineServiceRoutes`                                                          | 60     | 0     |
| imported descriptor                 | `from "./…<kind>(.js)"`                                                                      | 24     | 0     |
| default import of descriptor        | `import <name> from "…<kind or service>(.js)"`                                               | 42     | 0     |
| target/task by identifier           | `(target\|task\|store): <identifier>`                                                        | 18     | 0     |
| tools/errors list of identifiers    | `(tools\|errors): [<identifier>`                                                             | 12     | 0     |
| asTool                              | `.asTool(`                                                                                   | 18     | 0     |
| dependency map (identifier entries) | `(<dependency kind>): { <identifier> }`                                                      | 48     | 0     |
| service member maps                 | `defineService({ (functions\|tasks\|jobs\|events): {`                                        | 12     | 0     |
| error instance (new/throw)          | `(throw\|return) new <lowercase>(, fail(<id>, …), fail from relkit/functions`                | 6      | 0     |
| env builder                         | `env.string(…) and the like, env from relkit/config`                                         | 48     | 0     |
| handle key by stored ID             | `(cache\|buckets\|channels\|agents)["…"]`                                                    | 0      | 0     |
| flat providers map                  | `providers: { <key>: <adapter>( (no category)`                                               | 0      | 0     |
| check boolean                       | `unusedErrors: (true\|false)`                                                                | 0      | 0     |
| test providers                      | `resourceProviders, testProviders`                                                           | 6      | 0     |
| relkit/agents/<file> subpath        | `relkit/agents/<path> other than adapter`                                                    | 0      | 0     |
| dotted descriptor id                | `id: "<service>.<…>"`                                                                        | 96     | 0     |
| kebab or dotted key                 | `a quoted key with -, _ or . in database, cache, storage, ai, jobs, email or channel events` | 0      | 0     |
| rate-limit ref object               | `ref: { kind:`                                                                               | 0      | 0     |
| http.transform identifier           | `http.transform(<identifier>`                                                                | 6      | 0     |
| string agent model, no connection   | `a defineAgent call with a string model and no connection`                                   | 6      | 0     |
| Total                               |                                                                                              | 564    | 0     |

The same search over `relkit-docs`, `relkit-deploy`, `use-effect` and `.agents/traits` finds none.
Over every other skill it finds only `export default defineConfig(` and `target: any` in the
third-party `vitest` and `typescript-pro` skills, which are left alone.

Final output for the skill and its five copies:

```text
default-export (descriptor)              0
export const METHOD (route)              0
defineRoute / defineServiceRoutes        0
imported descriptor                      0
default import of descriptor             0
target/task by identifier                0
tools/errors list of identifiers         0
asTool                                   0
dependency map (identifier entries)      0
service member maps                      0
error instance (new/throw)               0
env builder                              0
handle key by stored ID                  0
flat providers map                       0
check boolean                            0
test providers                           0
relkit/agents/<file> subpath             0
dotted descriptor id                     0
kebab or dotted key                      0
rate-limit ref object                    0
http.transform identifier                0
string agent model, no connection        0
TOTAL                                    0
```

## 8.5 docs sweep

The 8.4 patterns over `apps/docs/content`, leaving out the 1.3 upgrade guide and the generated
`docs/api` and `docs/errors` pages. Release records keep their release's forms: 88 hits in
`blog/introducing-relkit.mdx`, `guides/upgrade/relkit-0-*` and `docs/changelog/*`. Every hit in a
current page or include is one of these:

- a durable ID kept by D1 (commerce task, job, cache, agent, error and persistence IDs; the 0.9
  guide's error);
- a LangChain-native tool or store in a runtime's options (`tools: [orderStatus]`, `store: memory`);
- a built-in error class or a same-file error `failEffect` needs (`emailSendFailed`, `orderNotFound`);
- a test that imports the descriptor it invokes, or a schema import;
- prose words the patterns match: "store", `context.fail(name, data)`, `http.transform(name, …)`.

```text
default-export (descriptor)              18
export const METHOD (route)              4
defineRoute / defineServiceRoutes        12
imported descriptor                      11
default import of descriptor             9
target/task by identifier                9
tools/errors list of identifiers         7
asTool                                   1
dependency map (identifier entries)      11
service member maps                      0
error instance (new/throw)               1
env builder                              0
handle key by stored ID                  0
check boolean                            1
test providers                           0
relkit/agents/<file> subpath             6
dotted descriptor id                     27
rate-limit ref object                    0
http.transform identifier                1
TOTAL                                    118
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/tasks/export-orders.task.ts:7	id: "orders.export-orders",
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/cache/rate-limits.cache--counters.ts:2	id: "orders.rate-limits",
target/task by identifier	_snippets/source/examples/commerce/src/services/orders/agents/order-support.agent.ts:18	store: orderMemory,
tools/errors list of identifiers	_snippets/source/examples/commerce/src/services/orders/agents/order-support.agent.ts:15	tools: [orderStatus],
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/agents/order-support.agent.ts:12	id: "orders.order-support",
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/agents/order-agent-persistence.ts:7	id: "orders.agent-checkpoints",
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/agents/order-agent-persistence.ts:12	id: "orders.agent-memory",
target/task by identifier	_snippets/source/examples/commerce/src/services/orders/agents/order-review.agent--review-graph.ts:18	store: orderMemory,
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/agents/order-review.agent--review-graph.ts:2	id: "orders.order-review",
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/errors/order-not-found.error.ts:6	id: "orders.not-found",
dotted descriptor id	_snippets/source/examples/commerce/src/services/orders/jobs/export-orders.job.ts:6	id: "orders.export-orders",
dotted descriptor id	_snippets/source/templates/default/v1/agent/tests/fixtures/mcp-options--private-tool.ts:4	id: "hello.privateLookup",
tools/errors list of identifiers	_snippets/source/templates/default/v1/agent/src/services/hello/agents/assistant.agent.ts:34	tools: [uppercase],
dotted descriptor id	_snippets/source/apps/docs/examples/migrate-0-9/src/services/orders/errors/order-not-found.error.ts:5	id: "orders.order-not-found.OrderNotFound",
target/task by identifier	_snippets/source/apps/docs/examples/names/orders/jobs/nightly-export.job.ts:1	/** A second job for the export task: it runs the export every night at midnight UTC. */
imported descriptor	_snippets/source/apps/docs/examples/order-status/tests/unit/update-status.function.test.ts:4	import { updateStatus } from "../../src/services/orders/functions/update-status.function.js";
imported descriptor	_snippets/source/apps/docs/examples/auth/refund-order.function.test.ts:5	import { refundOrder } from "./refund-order.function.js";
tools/errors list of identifiers	_snippets/source/apps/docs/examples/emails/send-receipt.function--failures.ts:1	errors: [emailSendFailed],
tools/errors list of identifiers	_snippets/source/apps/docs/examples/effect/get-order.function.ts:19	errors: [orderNotFound],
dotted descriptor id	_snippets/source/apps/docs/examples/agents/deepagents/support-checkpoints--persistence.ts:3	id: "support.checkpoints",
dotted descriptor id	_snippets/source/apps/docs/examples/agents/deepagents/support-checkpoints--persistence.ts:8	id: "support.memory",
target/task by identifier	_snippets/source/apps/docs/examples/agents/deepagents/research.agent--agent.ts:8	store: memory,
imported descriptor	_snippets/source/apps/docs/examples/export-orders/tests/unit/start-export.function.test.ts:4	import { startExport } from "../../src/services/orders/functions/start-export.function.js";
imported descriptor	_snippets/source/apps/docs/examples/postgres/place-order.ts:9	import { created as orderCreated } from "../events/order-created.event.js";
imported descriptor	_snippets/source/apps/docs/examples/orders-tutorial/steps/tests/tests/unit/orders-pricing.test.ts:4	import { priceOrder } from "../../src/services/orders/functions/price-order.function.js";
target/task by identifier	docs/integrations/langchain.mdx:65	migrations, and `relkit check` does not read their versions. Redis memory store: not supported;
error instance (new/throw)	docs/concepts/errors.mdx:43	| `context.fail(name, data)` | Does                                                                            |
target/task by identifier	docs/build/agents/checkpoints.mdx:59	- Redis memory store: not guaranteed. The tested `RedisStore` lacks the lifecycle methods and batch
http.transform identifier	docs/build/routes/requests.mdx:68	| `http.transform(name, source)`      | The source run through a `defineTransform`, by name |
```

## 9.2 open changes

Checked 2026-12-14 on branch `name-based-authoring`. Open changes: `fast-start-and-build` and `add-payload-content-service` (neither archived). Read: `openspec/specs/cli-scaffolding`, `public-authoring`, the delta specs of all three changes, and `add-payload-content-service`'s `design.md`, `tasks.md` and delta specs.

**Overlap check.** A script listed every requirement header under ADDED, MODIFIED, REMOVED and RENAMED in each change's `specs/*/spec.md`, by capability. No requirement is touched by two changes, so no requirement is modified by both with different text.

| Capability        | name-based-authoring                                                            | Other change                                                                                                                                             | Same requirement? |
| ----------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `cli-scaffolding` | 6 ADDED (Scaffolds write names, rename x2, migrations x3)                       | `add-payload-content-service`: 3 ADDED, MODIFIED "Complete add command surface". `fast-start-and-build`: MODIFIED "Post-install development preparation" | No                |
| `compiler-graph`  | 7 ADDED, MODIFIED "Source-scoped IDs are inferred except for public contracts"  | `fast-start-and-build`: 2 ADDED (cached check, stored results)                                                                                           | No                |
| `http-runtime`    | 2 ADDED (middleware and raw routes receive clients, rate limit names its store) | `add-payload-content-service`: ADDED "The client contract carries a content components hash"                                                             | No                |

`openspec validate` passes `--strict` for `name-based-authoring`, `add-payload-content-service` and `fast-start-and-build`.

One textual point, not a conflict: `add-payload-content-service` MODIFIES "Complete add command surface" and says commands "generate compile-ready source following current authoring conventions". After this change those conventions are the name forms, so its scaffold has to write them (below). It needs no change to this change's delta.

**Decision.** `add-payload-content-service` is open (0 of 35 tasks done), so there is no `content` scaffold in `packages/cli/src/scaffolding` to change. It has no notes convention (its folder holds `design.md`, `proposal.md`, `tasks.md`, `specs/`), so it is not edited. The list below is what its owner must adopt; it applies to its design decisions 2, 5 and 6, to task 3.3 and to task 5.1.

**What `add-payload-content-service` has to adopt**

1. Named exports under the word, one descriptor per file (D2). Design decision 6 writes several descriptors per file (`posts.functions.ts` exports `findPosts`, `getPost`, ...). Write `functions/find-posts.function.ts` exporting `findPosts`, and so on. The send-digest example in decision 5 uses `export default defineFunction`; write `export const sendDigest`. `service.ts` exports the service by name, not by default.
2. No dotted `id` (D1). The generated `id: "content.find-posts"` is reported as `RELKIT_ID_FORMAT` in a name-form service, and the `check.deprecated: "error"` that the templates set makes a new project fail `relkit check`. Write no `id`: the name is `content.findPosts`. The stored ID becomes `content.findPosts` instead of `content.find-posts`. The client path `api.content.findPosts` and the route IDs (from method and path) do not change; the function table in decision 6 needs the stored ID column corrected. Nothing is keyed by it in a new feature.
3. A list service (D7). `defineService({ functions: ["content.findPosts", ...] })` replaces `defineService({ functions: { ...contentFunctions } })`. A list service has no member map and exposes no members, so the `functions/index.ts` aggregator (`contentFunctions`) is not needed and the "do spread members resolve" fallback of task 3.3 becomes the default: `service.ts` names each member. Decide who owns it: `relkit content generate` must add new members to the list when a collection is added, and it may not change a file it did not generate, so either the generator owns the list (the file is generated) or the developer adds new names by hand. The design's "written once, then the developer's" does not hold with a list. One `defineService` call does not mix lists and maps.
4. Route files are a route map of names (D8). `export const GET = defineRoute({ target: content.findPosts })` imports the service object, which a list service does not have. Write `export const routes = defineRoutes({ GET: "content.findPosts", POST: "content.createPost" })`, and `DELETE: { target: "content.deletePost", successStatus: 202 }` where an option is needed. A route target is typed by `PublicFunctions`. A file has `routes` or named method exports, not both. For `rest: true`, the per-method raw routes stay named method exports; `ALL` stays reserved; a raw handler gets `relkit` only when it declares `dependencies`.
5. No import of another descriptor. Generated files import the definition (`content.ts`, plain data, not a descriptor) but never another function or the service. References to other descriptors are names, in lists: `dependencies: { functions: ["content.findPosts"] }`, a tool's `target`, an agent's `tools`. Errors the generated operations declare are listed by name (`errors: ["content.notFound"]`) and raised with `context.fail("content.notFound", data)`.
6. Configuration (D14, `application-configuration`). `PAYLOAD_SECRET` is added as `envVar.secret()` (the `env` builder in `relkit/config` is deprecated; `src/platform/env.ts` exports `env` by name). The `storage` entry key `media` is camelCase and reads `MEDIA_S3_*` then `S3_*`, as the design says. Any provider the scaffold adds goes under its category (`providers: { jobs: ... }`), and a feature selects its entry with `connection`.
7. Scaffold behaviour (`cli-scaffolding`, "Scaffolds write names"). In a service that still uses maps a scaffold keeps the map form; in a list service it adds the member by name. `relkit add content` creates the `content` service as a list service. It must not change the ID of a descriptor that exists, and `relkit add content` on an existing `content` service in the map form must keep maps.
8. Tests. Scaffold tests for `relkit add content` run the generated project through `relkit check` with `check.deprecated: "error"`, as the templates set it, so any earlier form fails.

**The function context statement.** The design's fact table says the function context is "a closed interface with `database`, `auth`, `constants`, `prompts`", and decision 2 and the `content-service` spec say the context does not change and `content.use(context)` / `content.system()` need no key on it. The second part still holds: this change adds no key to the context. The first part no longer describes it. With the list form (D3) the context follows the dependencies declared:

- A function with no `dependencies`, or with maps, still gets `context.database`, `constants` and `prompts` (8.5 decided). Nothing changes for it.
- Once any kind is a list, only what is listed is there. `databases: ["database"]` gives `context.database`; `constants` and `prompts` are listed by name; other dependencies are nested by service and name (`context.cache.orders.prices`). Ambient in the list form: `auth`, `env`, `log`, `trace`, `time`, `signal`, `invocation`.

What this means for `content`: `content.use(context)` reads the caller from `context.auth`, which is ambient in both forms, so it works in either. Its parameter type must ask for `auth` only, not for `database`. The generated operations declare no dependencies, so they keep the earlier context. The decision 5 example that reads `context.database` with `queryBuilder` needs `dependencies: { databases: ["database"] }` in a list-form function and works as written in a function with none. Update the fact-table row and the design text; the spec statement "The function context SHALL NOT gain a key" can stay.

## 9.3 unedited applications

Source: `git archive 5a8f84da6 examples/commerce templates/default/v1` into a scratch directory.
`5a8f84da6` is the branch's `HEAD`; its commits after the merge base `62c9132a0` are OpenSpec
commits only, and `git diff 62c9132a0 5a8f84da6 -- examples/commerce templates` is empty, so both
give the same files. The packages were rebuilt (`turbo run build` for `@relkit/cli...`,
`@relkit/testing` and commerce's dependencies). Each template copy's `node_modules` is a link to
a prepared copy whose `relkit` and `@relkit/*` entries link to the workspace packages; commerce's
`node_modules` links to `examples/commerce/node_modules`, and a `packages` link next to it serves
its `../../packages/cli/dist/bin.js` scripts. `node_modules/relkit` resolves to `packages/relkit`
in every copy. The only generator step applied to the template copies is its dotfile rename
(`env.local` to `.env.local`), with the service ports pointed at scratch containers.

Warnings per code from `relkit check --json` (every check exits 0, no errors):

| Code                                   | commerce | minimal | api | agent | fullstack | tasks |
| -------------------------------------- | -------- | ------- | --- | ----- | --------- | ----- |
| `RELKIT_EXPORT_DEFAULT`                | 47       | 2       | 7   | 5     | 5         | 4     |
| `RELKIT_DEPRECATED_ROUTE_EXPORTS`      | 15       | 1       | 3   | 1     | 1         | 1     |
| `RELKIT_DEPRECATED_REFERENCE_IMPORTS`  | 9        |         |     | 4     | 2         | 1     |
| `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS` | 6        |         | 1   |       |           |       |
| `RELKIT_DEPRECATED_ENV_BUILDER`        | 2        | 1       | 1   | 1     | 1         |       |
| `RELKIT_DEPRECATED_ERROR_INSTANCES`    | 2        |         |     |       |           |       |
| `RELKIT_DEPRECATED_HANDLE_KEYS`        | 1        |         |     |       |           |       |
| `RELKIT_DEPRECATED_PROVIDER_MAP`       | 1        |         |     |       |           |       |
| `RELKIT_ID_FORMAT`                     | 1        |         |     |       |           |       |
| `RELKIT_CONVENTION_NAME`               | 1        |         |     |       |           | 1     |
| Total warnings                         | 85       | 4       | 12  | 11    | 9         | 7     |

commerce also has one info, `RELKIT_EMAIL_LOCAL_OUTBOX`. `RELKIT_ID_FORMAT` is the channel event
key `status.changed`; `RELKIT_CONVENTION_NAME` is a job whose export is not named for its word
(`orders.cleanup` and `orders.exportOrdersJob` in commerce, the job in tasks).

| App       | `tsc --noEmit` | Tests   | Running (`relkit dev`, one route)               | Same IDs             |
| --------- | -------------- | ------- | ----------------------------------------------- | -------------------- |
| commerce  | pass           | 17 pass | `GET /orders/search` 401 (auth), no deprecation | same (unedited mode) |
| minimal   | pass           | 2 pass  | `GET /hello` 200, no deprecation                | same                 |
| api       | pass           | 6 pass  | `GET /hello` 200, no deprecation                | same                 |
| agent     | pass           | 6 pass  | `GET /hello` 200, no deprecation                | same                 |
| fullstack | pass           | 4 pass  | `GET /hello` 200, no deprecation                | same                 |
| tasks     | pass           | 1 pass  | `GET /health` 200, no deprecation               | same                 |

The type-check is TypeScript 7.0.2, the version the workspace links. commerce ran its own `dev`
script (setup, `db migrate up` on its SQLite file, `relkit dev`) with Redis in a scratch container
and the compose S3 and Inngest services; agent and fullstack used a scratch Redis, tasks a
scratch Postgres. The running applications printed no line containing "deprecat".

The tests of minimal, api, agent, fullstack and commerce use `resourceProviders: "fake"`, so
`createTestApplication` logs `RELKIT_DEPRECATED_TEST_PROVIDERS` once per test application, as
task 5.11 and the 8.3 table ("at startup") define. That is the test harness, not the running
application; every test passes.

## 9.4 suites

Run one at a time on 2026-12-14, in the task's order, on the branch's working tree. Times are
wall-clock seconds of the whole script.

| Command                          | Result                                                                                        | Time |
| -------------------------------- | --------------------------------------------------------------------------------------------- | ---- |
| `bun run check`                  | pass                                                                                          | 48   |
| `bun run typecheck`              | pass; commerce `relkit check` ok with 12 warnings and 1 info; rerun after the fixes: pass     | 4    |
| `bun run konsistent -- validate` | pass ("Configuration is valid.")                                                              | 1    |
| `bun run test:types`             | pass: six `tsc` fixture programs, 278 Bun tests                                               | 168  |
| `bun run test:packages`          | fail: Vitest 3561 pass, 4 skipped; Bun group 622 pass, 50 fail (third run, below)             | 2201 |
| `bun run test:compiler`          | pass: 531 Bun tests, 175 Vitest tests (graph)                                                 | 56   |
| `bun run test:editor`            | pass: 278                                                                                     | 141  |
| `bun run test:generator`         | pass on the second run: 214                                                                   | 275  |
| `bun run test:examples`          | pass: 70 turbo tasks; tests auth 3, data-model 12 + 5, schema-libraries 6, commerce 17, web 4 | 82   |
| `bun run test:docs`              | pass on the second run: 43 turbo tasks, 305 tests                                             | 129  |

Fixed on the way, all caused by this change's forms:

- `test:packages`, first run: the two inspector history tests (`history-load-node`,
  `history-survival-node`) generate the `api` template, which now sets `deprecated: "error"`, and
  added 1.x items files. `tests/fixtures/inspector/load-app.ts` now writes them in the name form
  (named exports, `errors: ["items.exists"]`, `context.fail`, list service, `defineRoutes`).
- `test:packages`, Bun group: six files asserted 1.x output and failed alone too.
  `packages/cli/commands-core.test.ts` and `packages/cli/tests/check-preflight-excludes.test.ts`
  now expect the two `RELKIT_EXPORT_DEFAULT` warnings of the unedited `valid-minimal` fixture;
  `packages/cli/editor.test.ts` reads commerce's `export const routes = defineRoutes(` and the
  current message; `packages/cli/route-review-regressions.test.ts` (with
  `tests/fixtures/cli/route-review-sources.ts`) and `packages/cli/route-module-check.test.ts` use
  the name form the minimal template now has.
- Product fix: a `defineRoutes` entry held in a variable (`defineRoutes({ GET: mapped })`) kept an
  `unbound.<uuid>` route ID in the graph, which `validateGraphShape` refuses. The compiler now
  infers the ID from method and path when the source cannot show an `id` and the runtime has none
  (`packages/cli/src/compiler/normalize-source-identities.ts`). Regression test in
  `tests/compiler/route-map.test.ts` with fixture `src/routes/held/route.ts`; it fails without the
  fix.
- `test:generator`, first run: one failure, `option-matrix` found
  `.relkit/generated/route-module-checks.ts` in the `tasks` template. That was ignored, untracked
  output of an earlier `relkit check` in `templates/default/v1/tasks/.relkit` (written 10:00, before
  this run); it was moved out of the repository and the rerun passed.
- `test:docs`, first run: `generate:check` reported
  `apps/docs/content/docs/api/events/defineeventfunctionoptions.mdx` stale (the optional `id` and
  `EventReference` of phase 8). `bun run generate` in `apps/docs` rewrote it; the rerun passed.

The third run failed in the one Bun process that runs the 174 CLI test files. Found and fixed
afterwards; none of the three causes is in this change's code:

- 49 tests in 26 files (`dev-reload/*`, `services/dev-environment-*`, `supervisor/*`, `rename/*`,
  `start-doctor/lockfile-reason`, `commands/mcp`) got empty output from every child process they
  started. Cause: `scripts/test-packages.ts` passed the files to `bun test` without `./`, and Bun
  reads a bare argument as a name filter. It then scans the whole checkout and keeps one open
  descriptor per directory it found: about 8,600 here, most of them ignored local output
  (`apps/docs` build output, `test-results/dev-loop-benchmark`, archived evidence). The tests then
  opened more, the process reached its descriptor limit (about 10,240), and new child processes got
  no pipes. A probe after each test showed 8,835 descriptors before the first test ran and an empty
  child output at test 280, with cwd and environment unchanged. With `./` paths a test process
  holds 15 descriptors. Fix: the script passes `./<file>`. The script is the same on `main`, so the branch point has
  the same flaw; how many tests it breaks depends on how many directories the checkout holds, so a
  clean CI checkout may not show it. A full run at the branch point was not made (about 40 minutes).
- `packages/cli/tests/commands/build-server-job-clients.test.ts`: `emailSources is not defined`,
  then `pdfSources is not defined`. The test evaluates `SERVER_RUNTIME_SOURCE` alone, which calls
  both since `cc0e4a1fd` (#258); the generated server defines them in the sources appended after it.
  Neither file differs from `main` (the merge base). The test now passes both as stubs; no product
  bug.
- Once the CLI group passed, the second Bun group ran for the first time and failed 6 tests
  (`inspector-api/compatibility/actions-templates`, `testing/tests/emails/application-emails`).
  Cause: `packages/relkit/tests/emails/loaded-modules.test.ts` (#258, unchanged) replaces
  `react-email` and the other engines with `mock.module`, which lasts for the rest of the process.
  Each of the three files passes alone; `loaded-modules` plus `actions-templates` fails. Fix: the
  script runs every Bun file that calls `mock.module(` in its own process.

Final `bun run test:packages` after the fixes (905 s): Vitest 3561 pass, 4 skipped; CLI Bun group
679 pass, 1 skipped, 1 fail (311 s, was 1631 s). The one failure,
`migration/codemods/dependencies-by-name` ("a job whose stored ID has no service"), was a test
edited by another session while the run was going (the file changed at the end of the run and the
group had two more tests than the run before); the file passes alone with the edit (11 pass). The
script stops at the first failed group, so the second Bun group did not run in this run; in the
run before it, with only the `mock.module` fix missing, it failed only the 6 tests that fix
addresses. Local CI on Linux (9.8) remains the authority.

Final run after the tooling fixes and the 9.6 review fixes: `bun run test:packages` passes (Vitest 3561 pass, 4 skipped; CLI Bun group 680 pass; second Bun group 446 pass; isolated mock files 5 pass). `bun run test:compiler` passes (531 Bun, 175 Vitest) after one 9.6 fix was narrowed (see 9.6).

## 9.6 traits and review

The traits MCP server loaded in the session still had the old `traits.ts` cached (`Config.redacted is not a function`), so the check ran through a fresh `traits mcp` process over stdio. It covered all 1182 TypeScript files the change added or edited (diff against `main` plus untracked files; `dist`, `.relkit`, `node_modules`, generated snippets and `.d.ts` excluded), in 40 batches with no errors.

| Measure                       | Count                                                 |
| ----------------------------- | ----------------------------------------------------- |
| Findings                      | 3062 (2878 violation, 184 inconclusive) in 1017 files |
| Violations on changed lines   | 2103                                                  |
| In product source and scripts | 1241                                                  |
| At probability 0.9 or more    | 212 in 178 files                                      |

The 212 strong findings by trait: explain-surprises-not-statements 155, prefer-effect-array-helpers 24, give-each-step-one-job 21, name-parameters-with-an-object 8, tag-each-failure-reason 2, separate-yields 1, read-time 1. Fixed: `code-receipt.ts` (filter then map) and stale or narrating comments. The rest follow the use-effect skill or established RelKit code (see Decided in `tasks.md`).

The `effect-reviewer` read the whole branch diff against `main` and passed with no must-fix. Its should-fix items were applied:

- `relkit migrate` named a job stored under a bare `name` (`cleanupOrders`) as `orders.cleanupOrders`, a name nothing has. The rule now leaves that dependency map and reports why. Regression tests are in `packages/cli/tests/migration/codemods/dependencies-by-name.test.ts`.
- `Relkit.Names.Jobs` no longer lists such a job, which matches the runtime. The first version of this fix dropped every undotted ID and broke the service-clash check (`tests/compiler/name-collision.test.ts`), so it now applies to jobs only.
- `service-lists.ts` uses `isDescriptorName` instead of a copied pattern.
- The migrate rule index header is current.

On re-reading, the reviewer passed every file except one test fixture, which used a job `name` with a dot; no job can have that. The fixture now uses `id: "orders.cleanup-orders", name: "cleanupOrders"`, and the dead `name` fallback is gone. Checks after the fixes: the codemod tests (129), the CLI and relkit typechecks, Prettier, `test:packages` and `test:compiler` all pass.

## 9.5 packed build

Run on 2026-12-14 on macOS (arm64), Bun 1.3.10. Paths are relative to the scratch folder. The
packages were built with `bun x turbo run build --filter=@relkit/cli... --filter=@relkit/testing`
and packed with `bun pm pack`. The repository's packed smokes (`scripts/pack-and-smoke-relkit.ts`,
`scripts/packed-scaffold-create.ts`) run create and check only, so this run used plain tarballs.
Each project points every first-party package at the tarballs through `file:` dependencies and
`overrides`. Postgres and Redis were local servers, with a throwaway database that was dropped
afterwards.

Commands, project A (packed CLI, `api` template):

1. `bun pm pack --destination p95/packs` in `relkit`, `@relkit/cli`, `@relkit/testing`,
   `@relkit/client`, `create-relkit`, `@relkit/postgres` and `@relkit/redis`.
2. `relkit create app-a --template api --directory app-a --no-install --no-git` with the packed CLI,
   then point `package.json` at the tarballs and `bun install`.
3. `relkit add function get-order --service orders`, `relkit add event order-placed --service orders`,
   `relkit add cache order-cache --service orders`, `relkit add task nightly-report --service orders`
   (all with `--no-install`).
4. A `job.schedules` entry (`nightly`, cron `0 2 * * *`) added to the task by hand; `relkit add` has
   no schedule flag.
5. `relkit rename function orders.getOrder orders.fetchOrder`, then again with `--write`.
6. `relkit check`, `tsc --noEmit`, `vitest run`.
7. `PORT=3955 relkit dev` with `DATABASE_URL` and `REDIS_URL` set, `curl /hello?name=RelKit`, stop.
8. `relkit build`.

Commands, project B (published 1.2.0, then the tarballs):

1. `bunx @relkit/cli@1.2.0 create app-b --template api --directory app-b --no-git --no-install`,
   `bun install` from npm, `relkit check`.
2. `bun scripts/same-ids.ts snapshot p95/app-b > b-old.json` from the repository root.
3. Point `package.json` at the tarballs, `bun install`; no source edits.
4. `relkit check`, `same-ids.ts snapshot` and `compare b-old.json b-upgraded.json`.
5. `PORT=3956 relkit dev`, `curl /hello?name=RelKit` and `POST /orders`, stop.
6. `relkit migrate` (preview), `relkit migrate --write`.
7. `relkit check`, `tsc --noEmit`, `same-ids.ts compare b-old.json b-migrated.json --migrated`.
8. `PORT=3956 relkit dev`, the same two requests, stop. `bun test` before and after the migration.

| Step                                        | Result                                                                                                                                                              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A: create with the packed CLI               | Pass (`relkit 1.2.0` from the tarball).                                                                                                                             |
| A: add function, event, cache               | Pass. The event and cache add `@relkit/postgres` and `@relkit/redis` to the config and dependencies.                                                                |
| A: add task                                 | First try failed with `RELKIT_DB_DEPENDENCY` because `--no-install` left `@relkit/postgres` uninstalled; passed after installing it.                                |
| A: schedule on the task                     | Pass; the graph lists schedule `nightly`.                                                                                                                           |
| A: rename `orders.getOrder` to `fetchOrder` | Pass: file moved, export and `service.ts` list updated, migration record written.                                                                                   |
| A: check, typecheck, tests                  | Pass, no diagnostics; `vitest run` 6 of 6.                                                                                                                          |
| A: dev and curl                             | Pass: `{"message":"Hello, RelKit!"}`.                                                                                                                               |
| A: build                                    | Pass, `.relkit/build` written.                                                                                                                                      |
| B: published create and check               | Pass on 1.2.0 from npm.                                                                                                                                             |
| B: upgrade to the tarballs, check           | Pass with 12 warnings: 7 `RELKIT_EXPORT_DEFAULT`, 3 `RELKIT_DEPRECATED_ROUTE_EXPORTS`, 1 `RELKIT_DEPRECATED_DEPENDENCY_IMPORTS`, 1 `RELKIT_DEPRECATED_ENV_BUILDER`. |
| B: same IDs after the upgrade               | `Same IDs (unedited mode).`                                                                                                                                         |
| B: dev and curl after the upgrade           | Pass: hello 200, `POST /orders` returns `totalCents: 200`. `bun test` 6 of 6.                                                                                       |
| B: `relkit migrate --write`                 | Pass; 18 files changed.                                                                                                                                             |
| B: check after the migration                | Pass with 1 warning, `RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS` (the migration keeps the orders maps because a test reads a member).                                   |
| B: typecheck after the migration            | Pass.                                                                                                                                                               |
| B: same IDs after the migration             | `Same IDs (migrated mode).` The unedited compare also shows no difference.                                                                                          |
| B: dev and curl after the migration         | Pass: hello 200, `POST /orders` 201 with `totalCents: 200`.                                                                                                         |
| B: `bun test` after the migration           | Fails 1 of 6, see below.                                                                                                                                            |

Open findings:

- After `relkit migrate --write`, `tests/unit/orders.function.test.ts` fails with
  `RELKIT_UNEXPECTED_DEFECT` ("Unexpected internal error"). The rule `dependencies-by-name` turns
  `createOrder`'s dependency into `["orders.priceOrder"]`, but the test still calls
  `invokeFunction(orders.createOrder, input)` with no `clients`, so the name has nothing to resolve
  to. The new template's test passes `clients.functions.orders.priceOrder` instead. The migration
  does not rewrite such a test, and the failure names no missing client.
- The migrate preview lists 16 items under "Change these by hand", but 15 of them are changes the
  migration makes itself ("Exported as env.", "Moved POST into one defineRoutes map"). Only the
  note that the orders member maps stay needs hand work.

Follow-up fix for the failing unit test:

- The rule `dependencies-by-name` now rewrites a test that called a map-form function without
  `clients`. It passes each child function it ran inline as an invoker:
  `{ clients: { functions: { orders: { priceOrder: (input: FunctionInput<typeof priceOrder>) => invokeFunction(priceOrder, input) } } } }`.
  It imports the child and `type FunctionInput`, and follows a target read through the service
  (`orders.createOrder`). When the function has other dependencies too, the rule leaves the call
  and lists it with the client to pass. Code: `dependencies-by-name-invokers.ts`.
- A list-form function dependency with no client now fails with
  `RELKIT_DEPENDENCY_NOT_CONFIGURED`, not `RELKIT_UNEXPECTED_DEFECT`. The message names the client
  and says to pass it in `clients`, for example
  ``Dependency "functions.orders.priceOrder" has no client. Configure it, or in a test pass it in `clients`.``
- Regression tests: `packages/cli/tests/migration/codemods/dependencies-by-name-invokers.test.ts`
  and a new case in `packages/testing/tests/application/clients-by-name.test.ts`.
- App B, rolled back with `relkit migrate --rollback <receipt>` and migrated again with the
  workspace CLI: the test gets the client, `bun test` passes 6 of 6 and `tsc --noEmit` is clean.
  App B still runs the packed 1.2.0 `relkit` and `@relkit/testing`, so the new error was checked
  in the workspace test only.

## 9.7 prepush

`bun run prepush` passed in five stitched passes on 2026-12-14. Each pass stopped at a stale test or example that still used a pre-change form; the fix went in, and the next pass resumed at the failed step. The full chain runs once more in 9.8's local CI on the commit.

| Pass | Steps that ran                                                                                                                                                                               | Result                                                                                                                                                                                                                                                                                                          |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `bun install --frozen-lockfile`, Prettier                                                                                                                                                    | Failed: three of this branch's files were not formatted (`apps/docs/data/derived-outputs.json`, `apps/docs/tsconfig.json`, `examples/data-model/src/services/users/service.ts`). Formatted.                                                                                                                     |
| 2    | install, Prettier, lint, relkit build, `check`, phase0 docs imports, konsistent validate, observability sinks, package typechecks, `tsc -b`, `test:types`, `test:certification`, `test:unit` | Failed in `test:unit`: `better-auth-environment` still expected `env.secret()`, and the docs skill named `examples/migrate`, which moved to `apps/docs/examples/migrate`. Both updated.                                                                                                                         |
| 3    | The whole chain again up to `test:contracts`, including `test:unit`, the compiler manifest, graph and job-name tests, and `test:graph`                                                       | Failed in `test:contracts`. `descriptor-cohort` expected the retired single export code; it now expects `RELKIT_EXPORT_NAME` or `RELKIT_EXPORT_DEFAULT`. `optional-ids` expected an event, bucket or cache without an ID to throw; under the name form it is unbound until the compiler names it. Both updated. |
| 4    | `test:contracts`, `test:security`, inspector `platform-cohort`, docs `test:installations`                                                                                                    | `test:installations` failed: the Inngest and Trigger.dev config examples and `build/services/runtime-handle.mdx` imported `env` as a default export. Switched to `import { env }`, and snippets regenerated.                                                                                                    |
| 5    | docs `test:installations`, `test:docs`, docs build                                                                                                                                           | Passed.                                                                                                                                                                                                                                                                                                         |

## 9.8 Local CI

`bun scripts/ci-local.ts --full` on `4323226fe` ran nine jobs. Six passed: job selection, static checks, the TypeScript 7 workspace type-checks, MySQL, the Postgres durable backend, and the gate's inputs. Three failed:

- Changeset coverage: `@relkit/postgres`, `@relkit/redis` and `@relkit/s3` had test-only changes with no Changeset. `.changeset/integration-entry-variables.md` adds patch releases, which these packages need anyway to publish against the new `relkit`.
- Types and focused tests: `tests/unit/agents-adapter-paths.test.ts` builds a TypeScript program over every declaration file and took 7.2 s in the container, past Bun's 5 s default. Its timeout is now 30 s.
- MongoDB database: containers left by an earlier local run held the job's container names. They were removed; nothing in the change was involved.

On `3c6625d85`, which holds both fixes, `ci-local.ts auto-changeset types-and-tests` and `ci-local.ts mongodb-backend` pass.

## 9.9 Pull request CI

[#262](https://github.com/rel-kit/relkit/pull/262) at `8dbd0db6d`: 71 checks pass, 5 skipped, none fail. Pushes after the first fixed creation and image fixtures still on the earlier forms, the docs test's `relkit` call on a fresh install, and migrate's summary, which listed its own edits under "Change these by hand".

Development-loop benchmark, reference container, three runs beside v1.2.0 on the same runner: within 15 percent of the previous release. Reload p95 at 100 functions was 965–1008 ms on the branch (v1.2.0: 933–936 ms); at 500 functions it was 2718–3003 ms. The reload budgets (300, 1000 and 2000 ms) are missed by v1.2.0 as well on this runner, and that gate is advisory. The blocking memory budget passes: `relkit check` adds 207–227 MiB to `tsc` at 100 functions against 260 MiB, where one v1.2.0 run added 309 MiB. The phase 3 concern did not show as a regression; the reload budget miss predates this change.
