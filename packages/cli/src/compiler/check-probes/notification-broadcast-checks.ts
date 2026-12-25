/**
 * `relkit check` for a broadcast (design D22, Labs). RelKit does not know whom it reaches, so it has
 * no inbox, waits for nobody and asks nobody's choice, and its entry has to know audiences.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { pushOf } from "../normalize-graph-app.js";
import type { NormalizedDescriptor } from "../normalize-types.js";
import { isRecord } from "../normalize-utils-values.js";
import { pushEntryBehaviorOf } from "./push-entry-behavior.js";

/** An option a broadcast cannot have. */
interface Finding {
  readonly what: string;
  readonly suggestion: string;
}

/**
 * The diagnostics of what a broadcast cannot have, for every broadcast.
 * @param descriptors - Normalized descriptors, the application among them.
 * @returns One error per option, at the notification.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationBroadcastDiagnostics(
  descriptors: readonly NormalizedDescriptor[],
): readonly Diagnostic[] {
  const application = descriptors.find((entry) => entry.kind === "app")?.value;
  return descriptors
    .filter((entry) => entry.kind === "notification" && isBroadcast(entry.value))
    .flatMap((entry) =>
      [...optionFindings(entry.value), ...entryFindings(application, entry)].map(
        ({ what, suggestion }) =>
          createDiagnostic({
            code: "RELKIT_NOTIFICATION_BROADCAST",
            severity: "error",
            message: `${entry.id} is a broadcast${what}`,
            suggestion,
            location: entry.source,
          }),
      ),
    );
}

/**
 * Whether a notification goes to an audience.
 * @param value - The evaluated notification.
 * @returns True for `broadcast: true`.
 * @experimental Notifications are Labs and can change in any release.
 */
export function isBroadcast(value: unknown): boolean {
  return isRecord(value) && value["broadcast"] === true;
}

function optionFindings(value: unknown): readonly Finding[] {
  if (!isRecord(value) || !isRecord(value["channels"])) return [];
  const push = pushOf(value);
  const findings: Finding[] = [];
  if (value["channels"]["inbox"] === true)
    findings.push({
      what: " and has its inbox on. A broadcast is push alone: RelKit does not know who it reaches.",
      suggestion: "Remove `inbox`, or remove `broadcast: true` and send to user IDs.",
    });
  if (push === undefined)
    findings.push({
      what: " and has push off, so it reaches nobody.",
      suggestion: "Remove `push: false`: a broadcast has push on.",
    });
  if (value["preference"] !== undefined)
    findings.push({
      what: " and sets preference, and no user's choice applies to it.",
      suggestion:
        "Remove `preference`. A user who does not want it leaves the group, the topic or the segment.",
    });
  if (push?.["after"] !== undefined)
    findings.push({
      what: " and sets after on push. A broadcast is handed to the provider at once.",
      suggestion: "Remove `after`, and send from a job when it has to wait.",
    });
  if (push?.["unless"] !== undefined)
    findings.push({
      what: " and sets unless on push, which reads an inbox that a broadcast does not have.",
      suggestion: "Remove `unless`.",
    });
  return findings;
}

/** Without a push entry another rule speaks: a broadcast needs one outside development. */
function entryFindings(
  application: unknown,
  notification: NormalizedDescriptor,
): readonly Finding[] {
  const selected = pushEntryBehaviorOf(application, notification);
  if (selected === undefined || selected.behavior["audiences"] !== undefined) return [];
  return [
    {
      what: `, and providers.push.${selected.entry} sends to no audience.`,
      suggestion:
        "Name an entry whose adapter sends to an audience with `connection`, or remove `broadcast: true` and send to user IDs.",
    },
  ];
}
