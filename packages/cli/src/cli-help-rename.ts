/** Static metadata shared by the rename parser, help, completion and generated reference. */
import { argument, command, example, option } from "./cli-help-builders.js";
import { projectRoot } from "./cli-help-options.js";

export const renameHelp = command(
  "rename",
  "Rename a descriptor and every reference to it",
  "relkit rename <kind> <from> <to> [--write]",
  {
    arguments: [
      argument("kind", true, "The descriptor's kind, such as function, task or job"),
      argument("from", true, "Its name, such as orders.getOrder"),
      argument("to", true, "The new name, in the same service, such as orders.fetchOrder"),
    ],
    options: [
      projectRoot,
      option("write", "boolean", "Apply the previewed edits and write a migration record"),
      option(
        "accept-identity-change",
        "boolean",
        "Allow a rename that moves a stored ID: a task, job, event, event function, cache, bucket, channel, notification or error",
      ),
    ],
    examples: [
      example(
        "relkit rename function orders.getOrder orders.fetchOrder",
        "Print the file move and every edit, and change nothing",
      ),
      example(
        "relkit rename function orders.getOrder orders.fetchOrder --write",
        "Apply the edits; a failed edit restores every file",
      ),
      example(
        "relkit rename cache orders.prices orders.priceList --write --accept-identity-change",
        "Rename a cache; entries stored under orders.prices are no longer read",
      ),
    ],
  },
);
