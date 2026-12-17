/**
 * Static help, completion and generated-reference metadata for `relkit cache`. The parser in
 * cli-command-cache.ts reads these names; nothing here reads or removes the cache.
 */
import { command, example } from "./cli-help-builders.js";
import { projectRoot } from "./cli-help-options.js";

/** Manages the check results `relkit dev`, `relkit check` and `relkit build` keep between runs. */
export const cacheHelp = command(
  "cache",
  "Manage the check results kept in .relkit/cache",
  "relkit cache <command>",
  {
    examples: [
      example("relkit cache clear", "Delete the cache; the next run checks from the start"),
    ],
    commands: [
      command(
        "clear",
        "Delete .relkit/cache; the next run checks from the start",
        "relkit cache clear",
        {
          examples: [
            example(
              "relkit cache clear",
              "Delete the cache of the application in the current folder",
            ),
          ],
          options: [projectRoot],
        },
      ),
    ],
  },
);
