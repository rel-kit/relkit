/** Codes reported by `relkit rename`. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const renameCodes = [
  {
    code: "RELKIT_RENAME_USAGE",
    title: "relkit rename needs a kind and two names",
    happened:
      "`relkit rename` was run without a kind, an old name and a new name, with a kind it does not rename, or with an option it does not know.",
    fix: "Run `relkit rename <kind> <old> <new>`, such as `relkit rename function orders.getOrder orders.fetchOrder`.",
  },
  {
    code: "RELKIT_RENAME_FAILED",
    title: "relkit rename failed",
    happened: "`relkit rename` stopped because of an error it does not know.",
    fix: "Fix the cause in the message, then run `relkit rename` again.",
  },
  {
    code: "RELKIT_RENAME_UNKNOWN",
    title: "No descriptor has that name",
    happened: "No descriptor of the kind given has the old name.",
    fix: "Check the kind and the name in `relkit graph`, then run `relkit rename` again.",
  },
  {
    code: "RELKIT_RENAME_INVALID",
    title: "The new name is not a name",
    happened:
      "The new name is not a service name and a word, such as `orders.fetchOrder`, or its word is one TypeScript reserves, such as `delete`, which cannot name an export.",
    fix: "Give a new name of the form `<service>.<word>` whose word is not reserved.",
  },
  {
    code: "RELKIT_RENAME_MAP_SERVICE",
    title: "A map service names its functions by key",
    happened:
      "The function belongs to a service that maps its members by key. There a function's name is its member key, which `relkit rename` does not rename.",
    fix: "Run `relkit migrate` so the service lists its members by name, then run `relkit rename` again.",
  },
  {
    code: "RELKIT_RENAME_TAKEN",
    title: "The new name is taken",
    happened:
      "Another descriptor of the same kind already has the new name. The message names its file.",
    fix: "Choose another name, or rename the other descriptor first.",
  },
  {
    code: "RELKIT_RENAME_SERVICE",
    title: "A rename keeps the service",
    happened:
      "The new name starts with another service. `relkit rename` changes the word and keeps the service.",
    fix: "Keep the service in the new name. To move a descriptor to another service, move its file there.",
  },
  {
    code: "RELKIT_RENAME_IDENTITY",
    title: "The rename changes a stored ID",
    happened:
      "The descriptor is a task, job, event, event function, cache, bucket, channel, notification or error. Its stored ID keys data or routing, such as task runs, schedules, cache entries and inbox items, and the rename changes that ID. Nothing was changed.",
    fix: "Run the command again with `--accept-identity-change` once nothing still needs the old ID, such as runs in progress or stored entries.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
