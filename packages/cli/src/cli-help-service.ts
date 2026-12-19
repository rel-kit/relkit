/**
 * Static help, completion and generated-reference metadata for `relkit service` (design D28 and
 * D29, Labs). The parser in cli-command-service.ts reads these names; nothing here reads a contract.
 */
import { argument, command, example, option } from "./cli-help-builders.js";
import { projectRoot } from "./cli-help-options.js";

/**
 * Reads the contracts of exported services: what a version changes, and what a package offers.
 * @experimental Exported services are Labs and can change in any release.
 */
export const serviceHelp = command(
  "service",
  "Read the contracts of imported and exported services",
  "relkit service <command>",
  {
    examples: [
      example("relkit service diff payments --to 1.6.0", "Show what 1.6.0 changes for the import"),
      example("relkit service info @acme/moyasar@2.0.0", "Print a version's contract"),
    ],
    commands: [
      command(
        "diff",
        "Show what a version changes; installs and writes nothing",
        "relkit service diff <name> --to <version>",
        {
          examples: [
            example(
              "relkit service diff payments --to 1.6.0",
              "Compare the installed version of the payments import with 1.6.0 from the registry",
            ),
          ],
          arguments: [
            argument("name", true, "An import's folder, or an exported service of this package"),
          ],
          options: [
            option("to", "string", "The version to compare with, read from the registry"),
            projectRoot,
          ],
        },
      ),
      command(
        "info",
        "Print a contract: props, hooks, requirements, variables and members",
        "relkit service info <package>[@<version>]",
        {
          examples: [
            example(
              "relkit service info @acme/moyasar@2.0.0",
              "Print the contract of 2.0.0 from the registry without installing it",
            ),
            example(
              "relkit service info payments",
              "Print the installed contract of the payments import and the entries it uses",
            ),
          ],
          arguments: [
            argument(
              "package",
              true,
              "A package, with @<version> to read it from the registry, or an import's folder",
            ),
          ],
          options: [projectRoot],
        },
      ),
    ],
  },
);
