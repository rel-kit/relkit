# Spike evidence (phase 1)

Measured on 2026-12-13 on the branch `name-based-authoring` at `5a8f84da6`, in a plain copy of the
repository (APFS clone, no Git branch or worktree). Nothing from the copy is kept on the branch but
this file and the entries under "Decided" in `tasks.md`. Compilers: TypeScript 5.9.3 (the version a
generated application starts with, resolved from `apps/docs`) and TypeScript 7.0.2 (the workspace
compiler and its language server).

## 1.2 Both dependency forms on the real `defineFunction`

**What was changed in the copy.**

- `packages/relkit/src/functions/dependency-names.types.ts` (new): empty `Relkit.Names.<Kind>`
  interfaces; `FunctionDependencyList` (each kind a list of names or service names, typed by the
  registry); `LooseDependencyList` (each kind `readonly string[]`); `IsListForm<D>`; the list clients,
  nested by service and word; a whole-service entry (`"orders"`) expands to every name of the
  service; `DependencyNameValidation<D>`, which replaces each wrong name by the names it could be.
- `function-context.types.ts`: the earlier interface became `FunctionDependencyMap`;
  `FunctionDependencies = FunctionDependencyMap | LooseDependencyList` is the constraint of every
  generic; `FunctionContextBase<D>` became a type alias whose clients follow the form
  (`IsListForm<D>`): the map form keeps local keys and the ambient `database`, `constants` and
  `prompts`; the list form has only `auth`, `env`, `log`, `trace`, `time`, `signal`, `invocation`,
  the nested clients, and `database` only when `databases` lists `"database"`.
- `define-function-inference.types.ts`: the repeated `dependencies?` (kept so the editor lists the
  kinds while inference is blocked) is `FunctionDependencyMap | FunctionDependencyList`.
- `define-function.types.ts`: the one call signature gains
  `DependencyNameValidation<NoInfer<Dependencies>>` beside the existing handler validation. Still
  one signature, no overload.
- `EventFunctionContext` became a type alias (an interface cannot extend the union);
  `function-dependency-copy.ts` keys its kind table by `FunctionDependencyMap`.
- Registry: a hand-written `Relkit.Names` for commerce's `orders` (`orders.prices`,
  `orders.rateLimits`, `orders.getOrder`, `orders.orderUpdates`) in a type fixture, and
  `orders.prices`, `orders.placed`, `orders.create` in the editor fixture's `registry.d.ts`.

**Checks run** (each once, on both compilers): `tsc -p tests/types/tsconfig.json` (every existing
type fixture plus the new list-form fixture) and `bun test ./tests/editor` (the editor probe suite,
TypeScript 5.9 language service and TypeScript 7 language server), with five new probes.

| Guarantee | TypeScript 5.9 | TypeScript 7 |
| --- | --- | --- |
| Map form compiles; context by local key | yes | yes |
| List form compiles; `context.cache.orders.prices`, `context.functions.orders.getOrder`, `context.channels.orders.orderUpdates` typed | yes | yes |
| Whole-service entry `cache: ["orders"]` gives every cache of `orders` | yes | yes |
| Undeclared name on the list context is an error; key type comes from the cache | yes | yes |
| Kinds suggested inside `dependencies`, list form (probe) | works | works |
| Kinds suggested inside `dependencies`, map form (existing probe) | works | works |
| Names suggested inside `cache: ["\|"]` (probe) | works | works |
| Wrong option value beside list dependencies: one error, on the option (`timeoutMs`), none in the handler | works | works |
| Same beside map dependencies | works | works |
| Wrong name `"orders.pricez"`: one error, on the string, none in the handler | works | works |
| Map form, a descriptor of the wrong kind in `functions: { wrong }`: one error | on `functions` | on `functions` |

The editor suite ran 251 tests, 0 failures, with the union types, the five new probes on each editor included.

**Two things the first attempt showed, and how they were fixed in the copy.**

1. Constraining the generic by the strict list (`readonly ("orders.prices" | …)[]`) made a wrong name
   fail inference. The parameter then fell back to its constraint, the union, so the map branch was
   chosen: 3 errors on TypeScript 5.9 and 4 on TypeScript 7 (one on each list, two in the handler).
   Fixed by inferring against `LooseDependencyList` and checking the names separately in
   `DependencyNameValidation`, on the string. A wrong name also gives its kind the whole registry,
   so the handler is not reported a second time.
2. Reading a kind as `(D & FunctionDependencyList)["cache"]` widened the declared tuple to the whole
   name union, so an undeclared cache was on the context. Fixed by reading the declared list without
   the intersection (`Get<D, "cache">`).

**What is lost.**

- The wrong-name error's text reads `Type 'string' is not assignable to type 'never'` (the inferred
  literal intersected with the allowed names). The place and count are right and the editor offers
  the names inside the quotes, but the text does not name them. Phase 3 should make the text name the
  valid names; it does not change the guarantee.
- In the earlier map form, a value of the wrong descriptor kind inside a kind's map
  (`functions: { wrong: <a task> }`) is still one error, but on the kind's key (`functions`), not on
  the nested property it was on before. `tests/types/function-inference.ts` moves its
  `@ts-expect-error` up by the same lines. This is the earlier, deprecated form; D3's rule applies.

## 1.3 Other forms on the real types

| Trial | Result (both compilers) |
| --- | --- |
| Whole-service entry from another service's function, `functions: ["orders"]` | Compiles; `context.functions.orders.getOrder` typed. The types cannot know the asking file, so visibility stays `RELKIT_DEPENDENCY_PRIVATE` in `relkit check` (D6) |
| Whole-service entry inside the service, `cache: ["orders"]` | Compiles; every cache of `orders` |
| `defineService({ functions: ["orders.getOrder"], tasks: ["orders.exportOrders"] })`, no imports | Compiles once `ServiceFunctionMap` and `ServiceTaskMap` accept name lists; the runtime copy needs list handling (task 2.10) |
| `defineService` with a wrong name in a list | One error, on the string |
| `defineService` mixing a list and a map | One error, on the second form (a separate check type beside the options, in `DefineService`) |
| `return context.fail("orders.notFound", data)` | Compiles; the return type stays the output |
| Bare `context.fail(...)` followed by code that relies on narrowing | Does not narrow: TypeScript treats a `never` call as an end of flow only when every name in the call has an explicit type, and the handler's `context` is inferred. The handler validation reports the widened return |

**Import-form cycle.** Two function files whose `dependencies` import each other
(`a.function.ts` → `{ functions: { b } }`, `b.function.ts` → `{ functions: { a } }`), loaded with
Bun: `ReferenceError: Cannot access … before initialization`. A function listing itself
(`export const self = defineFunction({ dependencies: { functions: { self } } })`) fails the same way.
`defineFunction` reads its dependency values when it runs, at module load, so a cycle of
earlier-form edges cannot load today. `relkit check` loads modules the same way.

## 1.7 Provider variables

**What each adapter reads when an option is left out** (the adapter's declared variable; `#` marks
variables an adapter reads through its own SDK, outside `variables`):

| Adapter | Package | Variables |
| --- | --- | --- |
| `resend()` | `integrations/packages/resend/src/resend.ts` | `RESEND_API_KEY` |
| `useSend()` | `integrations/packages/usesend/src/usesend.ts` | `USESEND_API_KEY`, `USESEND_URL` |
| `ses()` | `integrations/packages/ses/src/ses.ts` | `SES_REGION`, `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY` (a session token only as an option) |
| `inngest()` | `integrations/packages/inngest/src/index.ts` | `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`, `INNGEST_BASE_URL`, `INNGEST_SERVE_ORIGIN` |
| `trigger()` | `integrations/packages/trigger/src/index.ts` | `TRIGGER_SECRET_KEY`, `TRIGGER_PROJECT_REF`, `TRIGGER_API_URL` |
| `postgres()` | `integrations/packages/postgres/src/providers.ts` | `DATABASE_URL` |
| `mysql()` | `integrations/packages/mysql/src/providers.ts` | `MYSQL_URL` |
| `mongodb()` | `integrations/packages/mongodb/src/providers.ts` | `MONGO_URL` |
| `sqlite()` | `packages/relkit/src/database/sqlite.ts` | `DATABASE_PATH` |
| `redis()` | `integrations/packages/redis/src/redis.ts` | `REDIS_URL` |
| `s3()` | `integrations/packages/s3/src/s3.ts` | `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` |
| `aiSdkModel()`, `langchainModel()` | `integrations/packages/ai-sdk`, `integrations/packages/langchain` | # the model provider's own key (`OPENAI_API_KEY`, …), read by the provider SDK, not by RelKit |

The prefix rule lives in one function, `withVariables` in
`packages/relkit/src/app/app-entry-normalization.ts`: for a `database`, `cache` or `storage` entry
other than `default` it writes `<KEY>_<VARIABLE>` with `<VARIABLE>` as the fallback; for **every**
`providers` entry, and for `default`, it writes `<VARIABLE>` only.

**Fixture** (`providers: { email: resend(), marketing: resend() }`, run against the real `defineApp`):
`defineApp` throws `RELKIT_APP_ENTRY_NAME_CONFLICT: providers.email and providers.marketing read the
same variables. Pass the names of one as options.` (`packages/relkit/src/app/app-entry-checks.ts`).
With `marketing: resend()` alone, the entry's binding reads `RESEND_API_KEY`, unprefixed.

**What task 5.8 has to change** (5.7 changes `withVariables` and drops the conflict for `providers`):

| Place | File | Change |
| --- | --- | --- |
| Binding refs of each entry | `packages/relkit/src/app/app-entry-normalization.ts` (`withVariables`) | 5.7: `providers` entries other than `default` get `<KEY>_<VARIABLE>` with the fallback, as the other stores do; the category is not in the prefix |
| Same-variables conflict | `packages/relkit/src/app/app-entry-checks.ts` | 5.7: no longer fails two `providers` entries of one adapter without options |
| Resolution of a ref with a fallback | `packages/relkit/src/provider/binding-resolution.ts`, `packages/relkit/src/engine/provider-binding-resolution.ts` | Already reads the fallback; check it is reached for `providers` |
| Graph and manifest provider fields (the deployment output reads these) | `packages/cli/src/compiler/normalize-graph-provider-fields.ts` | List the prefixed name and its fallback |
| `relkit env` listing and the `.env` files it writes | `packages/cli/src/commands/env.ts`, `env-project.service.ts`, `env-format.ts`, `dev-environment-files.ts` | Name the prefixed variable and its fallback |
| `relkit docker` image and compose environment | `packages/cli/src/commands/docker-files.ts`, `docker-compose-files.ts` | Same |
| Docs configuration generators | `apps/docs/scripts/configuration-environment.ts`, `generate-configuration.ts` | Same |

## 1.9 Callers of the service member key

| Caller | File | What it does with the key | What it needs with lists (D7) |
| --- | --- | --- | --- |
| Source IDs of unbound service functions | `packages/cli/src/compiler/normalize-source-identities-members.ts`, `packages/cli/src/compiler/discovery/source-id.ts` (`encodeMemberIdEffect`) | An ID-less function's stored ID is `<service>.<member key in kebab-case>` | Nothing in a list service: the ID comes from the word. The migration writes the key as `id` and export name where the key differs from the file name (D7 point 1) |
| The handle's server paths | `packages/relkit/src/engine/runtime-handle.ts` (`memberDeclarations`), `packages/relkit/src/functions/runtime-handle.types.ts`, registry `HandleServices` in `packages/cli/src/compiler/context-registry.ts` | `relkit.functions.<service>.<key>`, and the same for events, tasks and jobs, built from the service object's maps | Build the path from each listed descriptor's word (its name), not from a key; typed from `Relkit.Names` (task 2.11) |
| Service route maps | `packages/relkit/src/routes/define-service-routes.ts`, `define-service-routes.types.ts` | `defineServiceRoutes(service, { GET: "<key>" })` and `{ member: "<key>" }` resolve the key on the service object | Deprecated by `route-map`; for a list service the entry is the function's name, so `defineServiceRoutes` needs either name lookup on a list service or a refusal that points to `defineRoutes` |
| Graph edges service → member | `packages/relkit/src/graph/service-nodes.types.ts`, `graph-validation.ts` (`edge.member`) | Each service-to-member edge carries the key | Carry the word; public and internal marking the same as for maps (task 2.10) |
| Inspector grouping | `apps/inspector/app/graph/graph-relationships.tsx` (shows `member <key>`), `apps/inspector/app/domains/domain-tree.ts` | Labels members by key | Show the name |
| Scaffolding | `packages/cli/src/scaffolding/project-discovery-members.ts` | Reads member names to add a member to a map | Add the name to the list (task 2.13) |
| Reserved member names | `packages/relkit/src/services/member-name.ts` | Rejects keys such as `id`, `kind`, `functions` | Not needed for lists: names are strings in an array. The words `id`, `kind` stay possible as descriptor words |
| Client registry | `packages/cli/src/client-generator/generate-registry-types.ts` | Uses a channel's presence `member`, not a service key | No change (it is not the service key) |

## 1.11 The entry each feature resolves to

The rule (`application-configuration`, "One selection rule"), as implemented in `selectDefaults`
(`packages/relkit/src/app/app-entry-normalization.ts`) and for jobs in `selectProfileValue`
(`packages/relkit/src/jobs/resolve-binding-support.ts`): the entry `connection` names, else
`default`, else the only entry that serves the capability. The jobs runtime checks "only" before
`default`; the result is the same in every case, because a single entry is the only candidate either
way.

| Application | Feature | Capability | Resolves to | By |
| --- | --- | --- | --- | --- |
| examples/commerce | `database` service | database | `database.default` (`sqlite()`) | entry `default` |
| examples/commerce | `orders.prices` cache | cache | `cache.requests` | named |
| examples/commerce | `orders.rate-limits` cache | cache | `cache.timeline` | named |
| examples/commerce | `announcements`, `orders.order-updates` channels | realtime | `cache.default` (`redis(REALTIME_REDIS_URL)`) | entry `default` |
| examples/commerce | `assets.assets`, `orders.agent-workspace` buckets | bucket | `storage.assets` | named |
| examples/commerce | `receipts.receipts` bucket | bucket | `storage.receipts` | named |
| examples/commerce | `orders.export-orders`, `orders.cleanup-orders` jobs and tasks | job | `providers.default` (`inngest()`) | entry `default` (also the only job service) |
| examples/commerce | `orders.order-receipt` email | email | `providers.email` (`resend()`) | the only email entry |
| examples/commerce | `orders.order-support`, `orders.order-deep` agents, state | agent-state | `cache.agents` | named (`state`) |
| examples/commerce | `orders.order-review` graph, state | agent-state | `cache.agents` | named (`connection`) |
| examples/commerce | agents' models | model | none: a model object from `createCommerceModel`, not a `providers` entry | — |
| templates agent, fullstack | assistant agent state; review graph | agent-state | `cache.default` | named `default` |
| template tasks | export job and task | job | `database.default` (`postgres()`) | the only job-capable entry |
| templates minimal, api | — | — | no feature uses an entry | — |
| tests/core-app | `database` service | database | `database.auth` | named |
| tests/core-app | caches, channel, event, event function, bucket | cache, realtime, event, bucket | the entry `default` of each store | entry `default` |
| tests/core-app | jobs and tasks | job | `database.default` (`postgres()`) | the only job-capable entry |
| tests/core-app | agent state; graph | agent-state | `cache.default` | named `default` |

**Keyed by a `providers` entry's key:** the stored profile name of its capability (jobs:
`runtime-selection-value.ts` stores `profile`; the jobs runtime's scope and run records carry it),
every `connection` that names it (`resolve-binding-support.ts`), the variable listings of 1.7, and the
name-conflict check against `database` entries (`RELKIT_APP_ENTRY_NAME_CONFLICT`,
`app-entry-checks.ts`).

**Commerce in the category form.** Commerce's `providers` is `{ default: inngest(), email: resend() }`.
In the category form with the keys kept it is `{ jobs: { default: inngest() }, email: { email:
resend() } }`. Applying the rule to each category gives `jobs` → `default` (entry `default`) and
`email` → `email` (the only entry), the same entries as the flat map, where the capability already
selects among `providers` and the key is the profile name. The real `defineApp` refuses a category
object today (`providers.jobs` is read as an entry), so this could not run before task 5.9 adds the
form; the runnable check moves to 5.9's verification (recorded under "Decided"). The rule
`provider-categories` keeps each entry's key (design D25), so stored profile names, `connection`
values and prefixed variables stay.

## 1.4 Registry and list form at 100 and 500 functions

**Method.** The copy's `scripts/dev-loop-benchmark/app-generator.ts` was given a switch that writes a
`Relkit.Names.Functions` registry (`src/relkit-names.d.ts`, one sorted entry per function, in the
generator's `typeof import(...)["default"]` form) and gives every function one list dependency on the
next function of its service (`dependencies: { functions: ["s3.f34"] }`, a ring of ten per service).
The benchmark apps declare no dependencies today, so "before" is the generator as published (map
form, no dependency) and "after" is the list form with the registry. The copy's runtime skips a list
when it copies dependencies (names are not resolved at run time before phase 3), so these numbers
measure type checking and reload, not graph edges. Both variants ran on the same build of the
copy's `relkit` with the 1.2 types.

`bun scripts/benchmark-dev-loop.ts --sizes <n> --saves 20` in host mode (not the reference
container, so not judged), Apple M1 Pro, 10 cores, 16 GiB, three runs of each variant and size, one
at a time, host load 5 to 8.

| Functions | Variant | Reload p95, runs (median) | `relkit check` peak (median) | `tsc` peak (median) | Added (median) | `relkit check` time (median) |
| --- | --- | --- | --- | --- | --- | --- |
| 100 | before | 625 / 602 / 593 ms (602) | 634 MiB | 324 MiB | 310 MiB | 2.6 s |
| 100 | after | 711 / 770 / 674 ms (711) | 629 MiB | 504 MiB | 124 MiB | 2.9 s |
| 500 | before | 1905 / 1913 / 1846 ms (1905) | 772 MiB | 634 MiB | 138 MiB | 6.8 s |
| 500 | after | 2555 / 2317 / 2268 ms (2317) | 1633 MiB | 1611 MiB | 22 MiB | 9.8 s |

**Against the published budgets** (reload p95 under 1 s at 100 and 2 s at 500; `relkit check` adds
at most 260 MiB at 100 and 150 MiB at 500, against the project's own `tsc`):

| Budget | Before (host) | After (host) | Verdict |
| --- | --- | --- | --- |
| Reload p95, 100 functions, under 1000 ms | 602 ms | 711 ms (+18%) | Met |
| Reload p95, 500 functions, under 2000 ms | 1905 ms | 2317 ms (+22%) | **Broken by the list form** |
| Added memory, 100 functions, at most 260 MiB | 310 MiB | 124 MiB | Met after; before is over on this host only (the reference container measured 201 MiB) |
| Added memory, 500 functions, at most 150 MiB | 138 MiB | 22 MiB | Met, but see below |

The added-memory budget is met only because the project's own `tsc` grew: at 500 functions the
type check of the application itself goes from 634 MiB to 1611 MiB and from 0.6 s to 3.3 s, and
`relkit check` from 772 MiB to 1633 MiB and from 6.8 s to 9.8 s. A developer's editor pays the same.

**Cause.** Measured with one plain `tsc -p` (`/usr/bin/time -l`) on further 500-function variants:

| Variant | `tsc` peak | `tsc` time |
| --- | --- | --- |
| Registry only, no dependency | 628 MiB | 0.56 s |
| Map form, acyclic chain (`f3` imports `f4`, one dependency each, 450 functions) | 809 MiB | 0.85 s |
| List form, the same acyclic chain | 1530 MiB | 3.31 s |
| List form, ring of ten (the benchmark's "after") | 1589 MiB | 3.16 s |
| List form, ring, clients looked up per name instead of a mapped type over the whole registry | 1589 MiB | 3.16 s |

The 500-entry registry costs nothing by itself, and a dependency in the map form costs about
180 MiB. The list form's typing costs about 720 MiB and 2.5 s more than the same dependencies in the
map form, cycles or not, and it is not the mapped client type over the whole registry (replacing it
changed nothing). What remains in the list path is the contextual type of each list (a union of every
name of the kind, 550 at 500 functions, in both the repeated constraint and the name check), the
`IsListForm` and validation conditionals evaluated per call, and the `typeof import(...)` lookup of
each declared name, which pulls the target file's full `defineFunction` inference into the caller's
check. Which of these dominates was not isolated in the time of the spike: phase 3 profiles it with
`tsc --generateTrace` before it ships the list form, and holds it to the budgets. This is for the
owner: the 500-function reload budget is broken by the list form as the spike typed it.

## 5.10 The code of the two-entries failure

Before task 5.10, a feature that two or more entries could serve, none keyed `default`, and that named
no `connection` failed `relkit check` with `RELKIT_PROVIDER_PROFILE_UNKNOWN` (`passProviders` and
`checkDatabaseService` in `packages/cli/src/compiler/normalize-pass-providers.ts`), the same code as a
`connection` that names no entry. Agent state with two cache entries and no `state` said `Provider
profile undefined does not provide agent-state` under that code (`normalize-provider-validation.ts`).
All three now report `RELKIT_CONNECTION_REQUIRED` with the names listed; a `connection` that names no
entry keeps `RELKIT_PROVIDER_PROFILE_UNKNOWN`. Both catalog entries say so, so the earlier code stays
findable: the new entry names `RELKIT_PROVIDER_PROFILE_UNKNOWN`, and that entry points to the new one.
The selection itself did not change (`selectDefaults` in `packages/relkit/src/app/app-entry-normalization.ts`,
`selectedProviderProfile` in the compiler): every feature of commerce resolves to the entry it used
before, in the flat and in the category form (`resolved` in `tests/fixtures/same-ids/commerce.json`).
