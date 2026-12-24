/**
 * `relkit check` for options of a notification that contradict each other (design D4 and D5, Labs):
 * channels that reach nobody, a condition on an inbox it does not use, and a preference to opt into
 * push that has no push, or that breaks through a user's focus.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import type { NormalizedDescriptor } from "../normalize-types.js";
import { isRecord } from "../normalize-utils-values.js";
import { isBroadcast } from "./notification-broadcast-checks.js";

/** A contradiction: its code, what is wrong and what to change. */
interface Finding {
  readonly code: "RELKIT_NOTIFICATION_CHANNELS" | "RELKIT_NOTIFICATION_PREFERENCE";
  readonly what: string;
  readonly suggestion: string;
}

/**
 * The diagnostics of contradicting options, for every notification that is not a broadcast, which
 * has rules of its own.
 * @param descriptors - Normalized descriptors.
 * @returns One error per contradiction, at the notification.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationOptionDiagnostics(
  descriptors: readonly NormalizedDescriptor[],
): readonly Diagnostic[] {
  return descriptors
    .filter((entry) => entry.kind === "notification" && !isBroadcast(entry.value))
    .flatMap((entry) =>
      findingsOf(entry.value).map(({ code, what, suggestion }) =>
        createDiagnostic({
          code,
          severity: "error",
          message: `${entry.id} ${what}`,
          suggestion,
          location: entry.source,
        }),
      ),
    );
}

/** The descriptor holds the defaults applied, so each channel is on or off here. */
function findingsOf(value: unknown): readonly Finding[] {
  if (!isRecord(value) || !isRecord(value["channels"])) return [];
  const { inbox, push } = value["channels"];
  const findings: Finding[] = [];
  if (inbox !== true && push === undefined)
    findings.push({
      code: "RELKIT_NOTIFICATION_CHANNELS",
      what: "has no channel on, so it reaches nobody.",
      suggestion: "Turn on `inbox` or `push` in its `channels`.",
    });
  if (inbox !== true && isRecord(push) && push["unless"] !== undefined)
    findings.push({
      code: "RELKIT_NOTIFICATION_CHANNELS",
      what: "sets unless on push and has its inbox off: unless reads the inbox to know what the user saw.",
      suggestion: "Turn on `inbox`, or remove `unless`.",
    });

  if (value["preference"] !== "optIn") return findings;
  if (push === undefined)
    findings.push({
      code: "RELKIT_NOTIFICATION_PREFERENCE",
      what: 'has preference: "optIn" and has push off, so there is nothing to opt into.',
      suggestion: 'Turn on `push` in its `channels`, or remove `preference: "optIn"`.',
    });
  if (value["urgency"] === "timeSensitive")
    findings.push({
      code: "RELKIT_NOTIFICATION_PREFERENCE",
      what: 'has preference: "optIn" and has urgency: "timeSensitive". A message people opt into, such as an offer, does not break through their focus.',
      suggestion: 'Remove `urgency: "timeSensitive"`, or remove `preference: "optIn"`.',
    });
  return findings;
}
