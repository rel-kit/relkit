/** Help, completion and generated documentation metadata of `relkit auth` and `relkit remove`. */
import { argument, command, option } from "./cli-help-builders.js";

const database = option(
  "database",
  "string",
  "The database service the auth entities belong to; required when the application has more than one",
);

export const authHelp = command(
  "auth",
  "Keep the auth entities in step with the Better Auth config",
  "relkit auth <command>",
  {
    commands: [
      command(
        "generate",
        "Regenerate the auth entities from the Better Auth config and create their migration; applies nothing",
        "relkit auth generate [--database <service>]",
        { options: [database] },
      ),
    ],
  },
);

export const removeHelp = command(
  "remove",
  "Remove a part of the application",
  "relkit remove <kind>",
  {
    commands: [
      command(
        "auth",
        "Remove a Better Auth plugin from the config, regenerate the auth entities and create the migration that drops its tables; that migration is never applied for you",
        "relkit remove auth <name> [--database <service>]",
        {
          arguments: [argument("name", true, "The Better Auth plugin, such as organization")],
          options: [database],
        },
      ),
      command(
        "service",
        "Labs: remove an imported service's folder, its variables in .env.example and the mount files that name only it; keeps its tables",
        "relkit remove service <name> [--drop-tables]",
        {
          arguments: [argument("name", true, "The imported service's folder, such as payments")],
          options: [
            option("project-root", "string", "Application directory (defaults to cwd)"),
            option(
              "drop-tables",
              "boolean",
              "Also create the migration that drops its tables; it is never applied for you",
            ),
          ],
        },
      ),
    ],
  },
);
