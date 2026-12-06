/** Shared database help, completion and generated documentation metadata. */
import { command, option } from "./cli-help-builders.js";

const database = option(
  "database",
  "string",
  "The database service, by its folder name; required when the application has more than one",
);

export const dbHelp = command(
  "db",
  "Manage application database migrations",
  "relkit db <command>",
  {
    commands: [
      command(
        "migrate",
        "Create, apply, revert and check the migrations of a database service. The database entry's variables come from the process environment and the application's .env, .env.<mode>, .env.local and .env.<mode>.local files; a value already in the process environment wins",
        "relkit db migrate <create | up | down | status>",
        {
          options: [
            option(
              "config",
              "string",
              "Drizzle config of an application that still uses @relkit/drizzle; defaults to drizzle.config.ts. Applications on relkit/database use the subcommands",
            ),
          ],
          commands: [
            command(
              "create",
              "Write one migration from the difference between the entities and the last recorded schema; applies nothing",
              "relkit db migrate create [--name <name>] [--initial] [--database <service>]",
              {
                options: [
                  option("name", "string", "A name added to the migration's file name"),
                  option(
                    "initial",
                    "boolean",
                    "Record the current schema as the first migration; marked applied when the tables exist",
                  ),
                  database,
                ],
              },
            ),
            command(
              "up",
              "Apply the pending migrations, each once",
              "relkit db migrate up [--to <name>] [--database <service>]",
              {
                options: [option("to", "string", "Stop after this migration"), database],
              },
            ),
            command(
              "down",
              "Revert the last applied migration, or down to a named one",
              "relkit db migrate down [--to <name>] [--database <service>]",
              {
                options: [option("to", "string", "Revert down to this migration"), database],
              },
            ),
            command(
              "status",
              "List applied, pending and unknown migrations",
              "relkit db migrate status [--check] [--database <service>]",
              {
                options: [
                  option(
                    "check",
                    "boolean",
                    "Fail when a migration is pending or the entities differ from the last recorded schema",
                  ),
                  database,
                ],
              },
            ),
          ],
        },
      ),
    ],
  },
);
