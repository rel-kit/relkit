/** Normalizes `relkit add notification` requests (Labs). */

import type { AddRequest, AddRequestBase } from "create-relkit/add-types";
import { normalizeArtifactName } from "./add-name.js";
import {
  one,
  optional,
  requiredName,
  usage,
  type ParsedAddArguments,
} from "./add-options-parser.js";
import { pushProviderRow, unknownPushProviderMessage } from "./push-providers.js";

/** Flags of the email and PDF commands, which a notification has no template for. */
const TEMPLATE_FLAGS = ["template", "share-template", "overwrite"] as const;

/** The folders of `src` that hold no service. */
const LAYOUT_FOLDERS: ReadonlySet<string> = new Set(["routes", "platform", "services"]);

/**
 * Builds a notification request.
 * @param parsed - Parsed arguments.
 * @param common - Shared project, service and installation fields.
 * @returns The request, or undefined for another kind.
 * @example notificationRequest(parseAddArguments(["notification", "Order Shipped"]), common);
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationRequest(
  parsed: ParsedAddArguments,
  common: AddRequestBase,
): AddRequest | undefined {
  if (parsed.kind !== "notification") return undefined;
  for (const flag of TEMPLATE_FLAGS)
    if (parsed.flags.has(flag) || parsed.values.has(flag))
      usage(`notification does not accept --${flag}.`);
  const provider = one(parsed.values, "provider");
  if (provider !== undefined && pushProviderRow(provider) === undefined)
    usage(unknownPushProviderMessage(provider));

  return {
    ...common,
    kind: "notification",
    name: requiredName(parsed),
    ...optional("provider", provider),
    ...optional("serviceFolder", serviceFolder(parsed)),
  };
}

/** Reads the folder of the notifications service, and refuses one the layout keeps for itself. */
function serviceFolder(parsed: ParsedAddArguments): string | undefined {
  const folder = one(parsed.values, "service-folder");
  if (folder === undefined) return undefined;
  const { fileStem } = normalizeArtifactName(folder);
  if (LAYOUT_FOLDERS.has(fileStem))
    usage(
      `src/${fileStem} is a folder of the application's layout and holds no service. Name another one with --service-folder, such as notifications.`,
    );
  return folder;
}
