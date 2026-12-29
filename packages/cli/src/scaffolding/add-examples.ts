/** One complete `relkit add` command per kind, shown when a required part of it is missing. */

import { ADD_FAILURE_CODES, AddScaffoldError, type AddKind } from "create-relkit/add-types";
import { createFailure } from "relkit/diagnostics/failure";

/** What follows `relkit add <kind>`; a kind without an entry takes only a name. */
const EXAMPLES: Partial<Record<AddKind, string>> = {
  agent: "support-agent --service support --instructions 'Answer questions about orders.'",
  "event-function": "send-receipt --service orders --event orders.created",
  job: "daily-report --service orders --target orders.buildReport",
  middleware: "require-user --path /account",
  prompt: "order-summary --service orders --text 'Summarize this order.'",
  route: "/orders --mode route",
  service: "billing",
  tool: "find-order --service orders --target orders.getOrder",
};

/**
 * Builds the usage failure of a missing name or option, with a command that has every part.
 * @param kind - The artifact kind the user asked for.
 * @param message - What is missing.
 * @returns The failure to throw.
 */
export function missingPart(kind: AddKind, message: string): AddScaffoldError {
  const code = ADD_FAILURE_CODES.usage;
  const command = `relkit add ${kind} ${EXAMPLES[kind] ?? "example --service orders"}`;
  const fix = { text: "Add the missing part, as in this example:", command };

  return new AddScaffoldError(code, message, undefined, createFailure({ code, message, fix }));
}
