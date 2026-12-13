/** Normalizes `relkit add email`, `relkit add pdf` and `relkit add pdf-block` requests. */

import type { AddRequest, AddRequestBase } from "create-relkit/add-types";
import {
  one,
  optional,
  requiredName,
  usage,
  type ParsedAddArguments,
} from "./add-options-parser.js";
import { emailProviderRow, unknownEmailProviderMessage } from "./email-providers.js";

/**
 * Builds an email, PDF or PDF block request.
 * @param parsed - Parsed arguments.
 * @param common - Shared project, service and installation fields.
 * @returns The request, or undefined for another kind.
 */
export function templateRequest(
  parsed: ParsedAddArguments,
  common: AddRequestBase,
): AddRequest | undefined {
  const values = parsed.values;
  if (parsed.kind === "pdf-block") {
    for (const flag of ["template", "provider"])
      if (one(values, flag) !== undefined) usage(`pdf-block does not accept --${flag}.`);
    return {
      ...common,
      kind: "pdf-block",
      name: requiredName(parsed),
      overwrite: parsed.flags.has("overwrite"),
    };
  }
  if (parsed.kind !== "email" && parsed.kind !== "pdf") return undefined;
  if (parsed.flags.has("overwrite")) usage(`${parsed.kind} does not accept --overwrite.`);
  const template = one(values, "template");
  const shareTemplate = parsed.flags.has("share-template");
  if (template !== undefined && shareTemplate)
    usage("--template and --share-template are exclusive.");
  const choice = {
    ...optional("template", template),
    ...(shareTemplate ? { shareTemplate: true } : {}),
  };
  if (parsed.kind === "pdf") {
    if (one(values, "provider") !== undefined) usage("pdf does not accept --provider.");
    return { ...common, kind: "pdf", name: requiredName(parsed), ...choice };
  }
  const provider = one(values, "provider");
  if (provider !== undefined && emailProviderRow(provider) === undefined)
    usage(unknownEmailProviderMessage(provider));
  return {
    ...common,
    kind: "email",
    name: requiredName(parsed),
    ...choice,
    ...optional("provider", provider),
  };
}
