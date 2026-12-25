/**
 * Plans the email entry of `relkit add email --provider`: with no entry that serves email, it adds
 * `providers.email.default`; with one, it changes nothing and says which entry is used; without the
 * flag, it says emails go to the local outbox. The values come from the one table in
 * `email-providers.ts`, and the edits from `render-provider-entry.ts`.
 */

import { Effect } from "effect";
import { ADD_FAILURE_CODES, AddScaffoldError } from "create-relkit/add-types";
import { domainError } from "create-relkit/generator-errors";
import {
  emailProviderRow,
  emailProviderValues,
  unknownEmailProviderMessage,
} from "./email-providers.js";
import { PlanBuilder } from "./plan-builder.js";
import { planProviderEntryEffect, usedProviderEntry } from "./render-provider-entry.js";

/**
 * Plans the entry, or the line that explains why there is none.
 * @param builder - Per-request planning owner.
 * @param provider - The `--provider` value, if any.
 * @returns Completion after the edits or the line are planned.
 */
export const planEmailProviderEffect = Effect.fn("Scaffold.emailProvider")(function* (
  builder: PlanBuilder,
  provider: string | undefined,
) {
  const row = provider === undefined ? undefined : emailProviderRow(provider);
  if (provider !== undefined && row === undefined)
    return yield* domainError(
      new AddScaffoldError(ADD_FAILURE_CODES.usage, unknownEmailProviderMessage(provider)),
    );
  const used = usedProviderEntry(builder, "email");
  if (used !== undefined) {
    const adapter = used.adapter === undefined ? "" : ` (${used.adapter})`;
    return yield* builder.noteEffect(
      `Emails use the existing email entry ${used.name}${adapter}; the configuration is unchanged.`,
    );
  }
  if (row === undefined)
    return yield* builder.noteEffect(
      `No email entry: relkit dev and tests store emails in the local outbox and send nothing. To send, run relkit add email with --provider ${emailProviderValues().join("|")}.`,
    );
  const entry = yield* planProviderEntryEffect(builder, "email", row, "relkit add email");
  yield* builder.noteEffect(
    `Emails use the new entry ${entry} (${row.factory}) with relkit dev --send-emails and relkit start; set ${row.variables.join(", ")} first. Without the flag, relkit dev stores them in the local outbox.`,
  );
});
