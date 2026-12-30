/**
 * Selects the lazy domains of the project tools: `mcp`, `migrate`, `rename`, `db`, `auth` and
 * `service`.
 * Split from `command-dispatch.ts`, which hands every command it does not select to this one.
 */
import { Effect, Layer } from "effect";
import { loadCommand } from "./command-load.js";
import { fail, type CliCommandContext } from "./main-support.js";
import type { CliInvocation } from "./cli-effect-runtime.js";

/**
 * Selects one lazy tool domain, retaining each branch's concrete typed failures and services.
 * @param invocation - Parsed command and original arguments.
 * @param context - Existing presentation and cancellation policy.
 * @returns The selected branch, or a failure for a command no domain implements.
 */
export function selectToolCommandEffect(invocation: CliInvocation, context: CliCommandContext) {
  const args = invocation.args;
  switch (invocation.command) {
    case "mcp":
      // Loaded on demand: the MCP server SDK is an optional peer that only `relkit mcp` needs.
      return loadCommand(
        () => import("./commands/mcp.js").catch(rethrowMissingServer),
        ({ mcpLiveLayer, runMcpEffect }) =>
          runMcpEffect(args, context).pipe(Effect.provide(mcpLiveLayer)),
      );
    case "migrate":
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/migrate.js"),
            import("./migration/layout-migration.service.js"),
            import("./migration/code-migration.service.js"),
          ]),
        ([migrate, layout, code]) =>
          migrate
            .runMigrateEffect(args, context)
            .pipe(
              Effect.provide(Layer.merge(layout.layoutMigrationLayer, code.codeMigrationLayer)),
            ),
      );
    case "rename":
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/rename.js"),
            import("./migration/layout-files.service.js"),
            import("./services/filesystem.service.js"),
            import("./services/process.service.js"),
          ]),
        ([rename, layout, files, processes]) =>
          rename
            .runRenameEffect(args, context)
            .pipe(
              Effect.provide(
                Layer.mergeAll(
                  layout.layoutFilesLayer,
                  files.fileSystemLayer,
                  processes.processLayer,
                ),
              ),
            ),
      );
    case "db":
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/db.js"),
            import("./services/process.service.js"),
            import("./services/filesystem.service.js"),
          ]),
        ([db, processes, files]) =>
          db
            .runDbEffect(args, context)
            .pipe(Effect.provide(Layer.merge(processes.processLayer, files.fileSystemLayer))),
      );
    case "auth":
    case "remove":
      // `remove service <name>` removes an import (Labs); `remove auth <plugin>` a Better Auth plugin.
      if (invocation.command === "remove" && args[0] === "service")
        return loadCommand(
          () =>
            Promise.all([
              import("./imports/import-command.js"),
              import("./services/process.service.js"),
              import("./services/filesystem.service.js"),
            ]),
          ([imports, processes, files]) =>
            imports
              .runRemoveServiceEffect(args, context)
              .pipe(Effect.provide(Layer.merge(processes.processLayer, files.fileSystemLayer))),
        );
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/auth.js"),
            import("./services/process.service.js"),
            import("./services/filesystem.service.js"),
          ]),
        ([auth, processes, files]) =>
          auth
            // `remove auth <plugin>`.
            .runAuthEffect(
              invocation.command === "remove" ? ["remove", ...args.slice(1)] : args,
              context,
            )
            .pipe(Effect.provide(Layer.merge(processes.processLayer, files.fileSystemLayer))),
      );
    case "service":
      return loadCommand(
        () =>
          Promise.all([
            import("./commands/service.js"),
            import("./services/http.service.js"),
            import("./services/filesystem.service.js"),
          ]),
        ([service, http, files]) =>
          service
            .runServiceEffect(args, context)
            .pipe(Effect.provide(Layer.merge(http.httpLayer, files.fileSystemLayer))),
      );
    default:
      return Effect.fail(
        fail("RELKIT_COMMAND_UNAVAILABLE", `Command is not implemented: ${invocation.command}`),
      );
  }
}

/**
 * Tells the package that is not there from another error of its import, which is its own.
 * @param error - Why the module of the command did not load.
 * @returns Never; it throws the coded failure or the same error.
 */
export function rethrowMissingServer(error: unknown): never {
  // Bun rejects with a value that is not always an Error.
  const { code, message } = Object(error) as {
    readonly code?: unknown;
    readonly message?: unknown;
  };
  if (
    code === "ERR_MODULE_NOT_FOUND" &&
    /['"]@modelcontextprotocol\/server/u.test(String(message))
  ) {
    throw fail(
      "RELKIT_MCP_SERVER_MISSING",
      "relkit mcp needs the @modelcontextprotocol/server package, which is not installed.",
    );
  }

  throw error;
}
