import { argument, command, option, title } from "./cli-help-builders.js";
import { templateCommands } from "./cli-help-add-templates.js";
import { notificationCommand } from "./cli-help-add-notification.js";
import { exportOption, importOptions } from "./cli-help-add-import.js";

const projectRoot = option("project-root", "string", "Application directory (defaults to cwd)");
const common = [
  projectRoot,
  option(
    "service",
    "string",
    "Existing generic service for domain artifacts or service routes; exclusive with --create-service",
  ),
  option(
    "create-service",
    "string",
    "Create and use a new generic service for a domain artifact or service route",
  ),
  option("no-install", "boolean", "Do not install newly required packages"),
] as const;

const profile = option(
  "profile",
  "string",
  "Compatible profile name; otherwise reuse a default/unique profile or add a default entry",
);
const internal = option("internal", "boolean", "Keep the artifact out of the public service API");
/** Builds a named artifact's static help with the common add flags.
 * @param name - Artifact kind used in invocation syntax.
 * @param description - Artifact purpose.
 * @param options - Kind-specific options appended after common flags.
 * @returns The pure artifact command node.
 */
const named = (
  name: string,
  description: string,
  options: readonly ReturnType<typeof option>[] = [],
) =>
  command(name, description, `relkit add ${name} [name]`, {
    arguments: [argument("name", false, `${title(name)} name`)],
    options: [...common, ...options],
  });

/**
 * Builds the help node for a provider-profile command such as `relkit add jobs`.
 * @param name - `jobs` or `events`.
 * @param description - Command purpose.
 * @returns The pure command node.
 */
const durableProvider = (name: "jobs" | "events", description: string) =>
  command(name, description, `relkit add ${name}`, {
    options: [
      projectRoot,
      option("no-install", "boolean", "Do not install newly required packages"),
      option("provider", "choice", "Provider (default: postgres)", [], ["postgres"]),
      option("profile", "string", "Profile name (default: the provider name)"),
    ],
  });

/** Pure artifact command tree; prompting and transactions belong to generator services. */
export const addHelp = command("add", "Add a compile-ready artifact", "relkit add <kind>", {
  commands: [
    named("service", "Create a domain service", [
      option(
        "full",
        "boolean",
        "Create the complete deterministic domain bundle; exclusive with --include",
      ),
      option(
        "include",
        "choice",
        "Artifact kind to include; repeatable",
        [],
        [
          "function",
          "task",
          "error",
          "event",
          "event-function",
          "job",
          "cache",
          "bucket",
          "tool",
          "prompt",
          "agent",
          "constants",
          "route",
        ],
        true,
      ),
      exportOption,
      ...importOptions,
    ]),
    named("function", "Create a callable function", [internal]),
    named("task", "Create a task artifact", [
      option("version", "string", "Task semantic version (default: 1)"),
      option(
        "execution",
        "choice",
        "Task execution model (default: durable)",
        [],
        ["durable", "retryable"],
      ),
    ]),
    named("error", "Create an internal typed error"),
    named("event", "Create an event contract", [internal, profile]),
    named("event-function", "Create an event-only function", [
      option("event", "string", "Event ID, binding, or filename"),
      option(
        "delivery",
        "choice",
        "Delivery mode (default: durable)",
        [],
        ["transient", "durable"],
      ),
      profile,
    ]),
    named("job", "Create an unscheduled single-attempt job", [
      option("target", "string", "Task ID; legacy callable function targets remain readable"),
      profile,
    ]),
    named("cache", "Create a cache descriptor and compatible profile", [
      profile,
      option("provider", "choice", "Cache provider", [], ["redis"]),
    ]),
    named("bucket", "Create a bucket descriptor and compatible profile", [
      profile,
      option("provider", "choice", "Bucket provider", [], ["s3"]),
    ]),
    named("tool", "Expose a callable function as an agent tool", [
      option("target", "string", "Existing callable function; exclusive with --create-function"),
      option("create-function", "string", "Create a callable function; exclusive with --target"),
      option(
        "side-effect",
        "choice",
        "Tool side-effect class (default: read)",
        [],
        ["none", "read", "write", "external"],
      ),
      option(
        "approval",
        "choice",
        "Tool approval policy (default: never)",
        [],
        ["never", "on-write", "always"],
      ),
    ]),
    named("prompt", "Create a reusable prompt", [
      option("text", "string", "Prompt text; repeatable", [], undefined, true),
    ]),
    named("agent", "Create an agent with a model, tools, and instructions", [
      option("model", "string", "Existing native model profile; omitted uses an offline model"),
      option("tool", "string", "Tool ID, binding, or filename; repeatable", [], undefined, true),
      option(
        "prompt",
        "string",
        "Service prompt ID, binding, or filename; exclusive with --instructions",
      ),
      option(
        "instructions",
        "string",
        "Inline instructions; exactly one of --prompt or --instructions is required",
      ),
    ]),
    named("constants", "Create a constants descriptor"),
    command("route", "Create a route or service route", "relkit add route [path]", {
      arguments: [argument("path", false, "URL route path")],
      options: [
        ...common,
        option(
          "mode",
          "choice",
          "Required headlessly: raw GET route or public service-member mappings",
          [],
          ["route", "service-route"],
        ),
        option("map", "key=value", "METHOD=member mapping; repeatable", [], undefined, true),
      ],
    }),
    named(
      "middleware",
      "Create pass-through route middleware, or mount a service's middleware by its <service>.<word> name",
      [
        option(
          "path",
          "string",
          "Validated middleware route scope; for <service>.<word>, defaults to the suggested path",
        ),
      ],
    ),
    named("transform", "Create a string request transform"),
    command(
      "database",
      "Create the database service: its database entry, an entity, the service and the migration scripts",
      "relkit add database [--driver <sqlite | postgres | mysql | mongo>]",
      {
        options: [
          ...common,
          option(
            "driver",
            "choice",
            "The database entry's driver (default: sqlite); postgres installs @relkit/postgres, mysql installs @relkit/mysql, mongo installs @relkit/mongodb",
            [],
            ["sqlite", "postgres"],
          ),
        ],
      },
    ),
    command(
      "auth",
      "Create Better Auth and its catch-all route, or enable a Better Auth plugin",
      "relkit add auth [name]",
      {
        arguments: [
          argument(
            "name",
            false,
            "A Better Auth plugin to enable, such as organization: adds it to the config, regenerates the auth entities and creates the migration",
          ),
        ],
        options: [
          ...common,
          option("adapter", "choice", "Authentication adapter", [], ["better-auth"]),
          option(
            "database-dialect",
            "choice",
            "Database dialect when one must be created (default: sqlite)",
            [],
            ["sqlite", "postgresql", "mysql"],
          ),
          option("base-path", "string", "Auth base path (default: /api/auth)"),
        ],
      },
    ),
    durableProvider("jobs", "Add a jobs provider profile"),
    durableProvider("events", "Add an events provider profile"),
    command("inspector", "Enable the inspector bridge and its local UI", "relkit add inspector", {
      options: [projectRoot, option("no-install", "boolean", "Do not install @relkit/inspector")],
    }),
    ...templateCommands(common),
    notificationCommand(common),
  ],
});
