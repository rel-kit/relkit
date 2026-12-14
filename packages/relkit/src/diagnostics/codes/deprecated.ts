/**
 * Codes for deprecated APIs. A deprecated API keeps working for one minor release, warns with its
 * code through `deprecated()`, and names its replacement. The three codes below belong to APIs
 * removed in 1.0.0; they stay in the catalog so their error pages still resolve.
 */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const deprecatedCodes = [
  {
    code: "RELKIT_DEPRECATED_APP_PACKAGE",
    title: "@relkit/app was removed",
    happened:
      "The application imports `@relkit/app`. RelKit's core package became `relkit` in 0.9.0, when `@relkit/app` was deprecated; it was removed in 1.0.0, and no `@relkit/app` release works with RelKit 1.0.",
    fix: "Run `relkit migrate` to rewrite `@relkit/app` imports to `relkit`, then remove `@relkit/app` from your dependencies.",
  },
  {
    code: "RELKIT_DEPRECATED_BETTER_AUTH_OPTIONS",
    title: "Better Auth options were removed",
    happened:
      "`defineBetterAuthService` received Better Auth options. That form was deprecated in 0.9.0 and removed in 1.0.0: the service takes the instance `betterAuth()` returns, as `{ auth }`.",
    fix: "Write a Better Auth file with `betterAuth({ … })` and pass its instance as `defineBetterAuthService({ auth })`. Run `relkit migrate` to move the options into that file.",
  },
  {
    code: "RELKIT_DEPRECATED_TASK_LOGGING",
    title: "logging of a task was removed",
    happened:
      "A task sets `logging` in `defineTask`. The option never had an effect: no jobs backend read its `level` or its `redact` list. It was deprecated in 0.9.2 and removed in 1.0.0, so `defineTask` now refuses it.",
    fix: "Remove `logging` from the task. To keep a value out of recorded telemetry, list its key in `telemetry.redaction.redactKeys` of `defineApp`; to log less, set the application's log level.",
  },
  {
    code: "RELKIT_DEPRECATED_CHECK_BOOLEAN",
    title: "check.unusedErrors takes a level",
    happened:
      '`check.unusedErrors` in `relkit.config.ts` is `true` or `false`. It takes a level now: `"off"`, `"warn"` or `"error"`. The boolean works for one minor release. `true` is read as `"warn"` and `false` as `"off"`.',
    fix: 'Write `unusedErrors: "warn"` for `true` and `unusedErrors: "off"` for `false`, or run `relkit migrate` to rewrite it.',
  },
  {
    code: "RELKIT_DEPRECATED_SERVICE_MEMBER_MAPS",
    title: "Service maps its members by key",
    happened:
      'A `defineService` call maps its functions, events, tasks or jobs by key, such as `functions: { createOrder }`. Name lists replace member maps: `functions: ["orders.createOrder"]`. Maps work for one minor release.',
    fix: "Run `relkit migrate`. Rule `service-name-lists` lists the members by name, keeps every durable stored ID and lists the IDs that change in spelling. A service whose members other code reads, such as `defineServiceRoutes(orders, …)` or `orders.createOrder` in another file, keeps its maps; the preview names the file.",
  },
  {
    code: "RELKIT_DEPRECATED_DEPENDENCY_IMPORTS",
    title: "Dependencies are maps of imported descriptors",
    happened:
      'A function, task or event function declares `dependencies` as maps of descriptors it imports, such as `cache: { prices }`. Lists of names replace them: `cache: ["orders.prices"]`, read at `context.cache.orders.prices`. Maps work for one minor release. `relkit check` reports each definition once, at the level of `check.deprecated`; the running application prints nothing.',
    fix: "Run `relkit migrate`. Rule `dependencies-by-name` turns the maps into lists, adds the service to each handler path, and lists what it cannot rewrite.",
  },
  {
    code: "RELKIT_DEPRECATED_EVENT_ID",
    title: "Event function names its event by stored ID",
    happened:
      'An event function declares `event` as the event\'s stored ID, such as `"orders.order-created"`, and the event\'s name is spelled otherwise: `"orders.orderCreated"`. The stored ID works for one minor release. `relkit check` reports it at the level of `check.deprecated`.',
    fix: 'Write the event\'s name: `event: "orders.orderCreated"`. The function consumes the same event.',
  },
  {
    code: "RELKIT_DEPRECATED_ERROR_INSTANCES",
    title: "Handler builds its declared error",
    happened:
      "A function, task or event-function handler raises a declared error with `new orderNotFound(...)` or with the `fail` helper. `context.fail` replaces both. They work for one minor release. `relkit check` reports each place at the level of `check.deprecated`; the running application prints nothing.",
    fix: 'List the error by name, `errors: ["orders.notFound"]`, and write `return context.fail("orders.notFound", { orderId })`. The code stays the stored ID. Run `relkit migrate`: rule `context-fail` rewrites the calls it can follow.',
  },
  {
    code: "RELKIT_DEPRECATED_ROUTE_EXPORTS",
    title: "Route file uses defineRoute or defineServiceRoutes",
    happened:
      'A route file defines its routes with `defineRoute` exports or with `defineServiceRoutes`. One `routes` map replaces both: `export const routes = defineRoutes({ GET: "orders.getOrder" })`. They work for one minor release. `relkit check` reports each call once, at the level of `check.deprecated`; the running application prints nothing.',
    fix: "Run `relkit migrate`. Rule `route-map` rewrites the file into one `defineRoutes` map with function names and keeps each route's ID.",
  },
  {
    code: "RELKIT_DEPRECATED_REFERENCE_IMPORTS",
    title: "Reference is an imported descriptor",
    happened:
      "A job's `task`, a tool's `target`, an agent's `tools`, a rate limit's `store` or `http.transform` holds an imported descriptor, or a tool comes from `asTool()`. Names replace them, such as `task: \"orders.exportOrders\"` and `defineTool({ target: \"orders.getOrder\" })`. Imports work for one minor release. `relkit check` reports each place once, at the level of `check.deprecated`; the running application prints nothing.",
    fix: "Write the name of what the import gave, or run `relkit migrate`: rule `references-by-name` writes the names and lists what it cannot rewrite.",
  },
  {
    code: "RELKIT_DEPRECATED_ENV_BUILDER",
    title: "Configuration uses env",
    happened:
      'A file imports `env` from `relkit/config` or `relkit`. The builder is named `envVar` now: `envVar.string("DATABASE_URL")`. `env` is the same builder and works for one minor release. `relkit check` reports each import at the level of `check.deprecated`; the running application prints nothing.',
    fix: "Import `envVar` instead of `env`, or run `relkit migrate`: rule `env-var` rewrites the import and its uses.",
  },
  {
    code: "RELKIT_DEPRECATED_PROVIDER_MAP",
    title: "providers is a flat map",
    happened:
      "`providers` in `defineApp` keys its adapters directly, such as `providers: { default: inngest(), email: resend() }`. Entries are grouped by category now: `ai` for models, `jobs` for job services and `email` for email services, such as `providers: { jobs: { default: inngest() }, email: { email: resend() } }`. The flat map works for one minor release. `relkit check` reports it once, with the category form of the same entries, at the level of `check.deprecated`; the running application prints nothing.",
    fix: "Move each entry into its category under the key it has, so its stored name, its `connection` values and its variables stay. Or run `relkit migrate`: rule `provider-categories` moves them.",
  },
  {
    code: "RELKIT_DEPRECATED_HANDLE_KEYS",
    title: "Handle reads a client by stored ID",
    happened:
      'Code reads a cache, bucket, channel or agent on the handle by its stored ID, such as `relkit.cache["orders.prices"]`. The handle nests them by service and name now: `relkit.cache.orders.prices`, and `relkit.agents.orders.orderSupport` for the stored ID `orders.order-support`. The ID key works for one minor release. `relkit check` reports each read at the level of `check.deprecated`; the running application prints nothing.',
    fix: "Read the client by service and name, or run `relkit migrate`: rule `handle-paths` rewrites the reads.",
  },
  {
    code: "RELKIT_DEPRECATED_TEST_PROVIDERS",
    title: "Test uses resourceProviders or providers",
    happened:
      '`createTestApplication` received `resourceProviders: "fake"` or `providers` keyed by capability, such as `providers: { bucket: { assets: fake } }`. Tests name entries as the configuration does now: `fakes: "all"` gives every entry its fake, and `replace: { storage: { assets: fake } }` replaces one, with `app.fakes.storage.assets` to read it. The earlier options work for one minor release and warn once when the test starts.',
    fix: 'Write `fakes: "all"` and `replace` keyed by `database`, `cache`, `storage` or `providers` and the entry, or run `relkit migrate`: rule `test-fakes` rewrites them.',
  },
  {
    code: "RELKIT_DEPRECATED_AGENT_MODEL",
    title: "Agent selects its model with model",
    happened:
      'An agent names its model entry with a string `model`, such as `model: "smart"` or `model: "smart:gpt-5-mini"`. An agent names its `providers.ai` entry with `connection` now, and `model` beside it only replaces the model name the entry binds: `connection: "smart", model: "gpt-5-mini"`. The string works for one minor release. `relkit check` reports it at the level of `check.deprecated`; the running application prints nothing.',
    fix: 'Write `connection: "smart"`, with `model: "gpt-5-mini"` for an `entry:model` string, or run `relkit migrate`: rule `agent-connection` rewrites it.',
  },
  {
    code: "RELKIT_DEPRECATED_AGENT_SUBPATHS",
    title: "Code imports a per-file agents path",
    happened:
      "A file imports a per-file path such as `relkit/agents/agent-telemetry` or `relkit/agents/approval`. These paths served RelKit's agent integrations, and `relkit/agents/adapter` now holds everything they exported. Each path re-exports the same values from it and works until RelKit 2.0. `relkit check` reports each import at the level of `check.deprecated`; the running application prints nothing.",
    fix: "Import each name from `relkit/agents` when it exports it, else from `relkit/agents/adapter`. Or run `relkit migrate`: rule `agents-adapter-import` points every import at `relkit/agents/adapter`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];

/** The code of a deprecated API, for `deprecated()`. */
export type DeprecatedCode = (typeof deprecatedCodes)[number]["code"];
