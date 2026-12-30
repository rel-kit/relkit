/** Constructs the pure CLI command tree with shared help and completion metadata. */
import { Command } from "effect/cli";
import { migrateCommand } from "./cli-command-migrate.js";
import { renameCommand } from "./cli-command-rename.js";
import { dbCommand } from "./cli-command-db.js";
import { authCommand, removeCommand } from "./cli-command-auth.js";
import { inspectorCommand } from "./cli-command-inspector.js";
import { mcpCommand } from "./cli-command-mcp.js";
import { basicCommands } from "./cli-command-basic.js";
import { addCommand } from "./cli-command-add.js";
import { dockerCommand } from "./cli-command-docker.js";
import { cacheCommand } from "./cli-command-cache.js";
import { serviceCommand } from "./cli-command-service.js";
import { groupCommands } from "./cli-command-groups.js";
import { booleanFlag, document, type SelectInvocation } from "./cli-command-shared.js";
import { JSON_FLAG, VERBOSE_FLAG } from "./cli-root-flags.js";

/** Builds the pure parser tree from the metadata exported to documentation.
 * @param select - Synchronous callback recording the parsed invocation.
 * @returns The typed root command; construction acquires no application services.
 */
export function createCliCommand(select: SelectInvocation) {
  const [create, dev, check, build, start, doctor] = basicCommands(select);
  const [graph, env, client, jobs] = groupCommands(select);
  const add = addCommand(select);
  return document(
    Command.make("relkit").pipe(
      Command.withSharedFlags({
        json: booleanFlag([], JSON_FLAG),
        verbose: booleanFlag([], VERBOSE_FLAG),
      }),
      Command.withSubcommands([
        create,
        add,
        removeCommand(select),
        migrateCommand(select),
        renameCommand(select),
        dbCommand(select),
        authCommand(select),
        dev,
        inspectorCommand(select),
        mcpCommand(select),
        check,
        build,
        cacheCommand(select),
        start,
        graph,
        env,
        doctor,
        dockerCommand(select),
        client,
        jobs,
        serviceCommand(select),
      ]),
    ),
    [],
  );
}
