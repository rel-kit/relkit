import { argument, command, option } from "./cli-help-builders.js";
import type { CliHelpOption } from "./cli-help-types.js";
import { pushProviderValues } from "./scaffolding/push-providers.js";

/**
 * Builds the help of `relkit add notification`.
 * @param common - The common add flags.
 * @param providers - The `--provider` values; tests pass their own table's.
 * @returns The command node.
 * @example notificationCommand(common).name; // "notification"
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationCommand(
  common: readonly CliHelpOption[],
  providers: readonly string[] = pushProviderValues(),
) {
  return command(
    "notification",
    "Labs: create a notification; the first also creates the notifications service and its routes",
    "relkit add notification [name]",
    {
      arguments: [argument("name", false, "Notification name")],
      options: [
        ...common,
        option(
          "provider",
          "string",
          `Push it to devices too, and add a push entry with this adapter when the application has none: ${providers.join(", ")}`,
        ),
        option(
          "service-folder",
          "string",
          "Folder of the notifications service, which names its routes and tables (default: notifications)",
        ),
      ],
    },
  );
}
