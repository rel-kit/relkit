/**
 * What the Notifications pages say about a notification: the fields of its row, where its push
 * goes, what a test send will do and did, and which input fields the application refused.
 */
import { actionCause, issueWords } from "./action-answer";
import type { InspectorObject } from "./api-types";
import { InspectorApiError } from "./api-types";
import { actionFailure } from "./inspector-actions";
import type {
  InspectorNotification,
  InspectorNotificationPush,
  InspectorNotificationSent,
} from "./notification.types";
import { schemaStrings, schemaText } from "./schema-model";

/** What the list shows of a notification of the graph. */
export interface NotificationFields {
  readonly id: string;
  readonly domainId: string;
  readonly channels: readonly string[];
  readonly preference: InspectorNotification["preference"];
  readonly urgency: string;
  readonly broadcast: boolean;
}

/**
 * Reads the listed fields of a notification node.
 * @param node - A graph node or an item of the `notifications` collection.
 * @returns The fields; `optOut` when the node names no preference.
 */
export function notificationFields(node: InspectorObject): NotificationFields {
  const { preference } = node;
  return {
    id: schemaText(node.id),
    domainId: schemaText(node.domainId),
    channels: schemaStrings(node.channels),
    preference: preference === "required" || preference === "optIn" ? preference : "optOut",
    urgency: schemaText(node.urgency),
    broadcast: node.broadcast === true,
  };
}

const PREFERENCES: Readonly<Record<InspectorNotification["preference"], string>> = {
  required: "Always sent; the user cannot turn it off",
  optIn: "Push is off until the user turns it on",
  optOut: "On; the user can turn each channel off",
};

/** Who decides whether a user gets the notification, in words. */
export function preferenceText({
  broadcast,
  preference,
}: Pick<InspectorNotification, "broadcast" | "preference">): string {
  return broadcast ? "None applies to a broadcast" : PREFERENCES[preference];
}

/** An entry with its adapter, such as `default (fcm)`. */
function entryName({ entry, adapter }: InspectorNotificationPush): string {
  return adapter === null ? (entry ?? "") : `${entry} (${adapter})`;
}

const PUSH_GOES: Readonly<
  Record<InspectorNotificationPush["destination"], (push: InspectorNotificationPush) => string>
> = {
  entry: (push) => `Through the entry ${entryName(push)}`,
  outbox: (push) =>
    push.entry === null
      ? "To the local outbox; there is no push entry"
      : `To the local outbox, not the entry ${entryName(push)}`,
  none: () => "Nowhere; there is no push entry",
};

/** Where the push of a notification goes, in words. */
export function pushDestinationText(push: InspectorNotificationPush): string {
  return PUSH_GOES[push.destination](push);
}

/** When the push leaves, such as `After 2 minutes, unless the inbox item was seen`. */
export function pushTimingText({ after, unless }: InspectorNotificationPush): string {
  const start = after === null ? "At once" : `After ${after}`;
  return unless === null ? start : `${start}, unless the inbox item was ${unless}`;
}

const PUSH_SENDS: Readonly<
  Record<InspectorNotificationPush["destination"], (push: InspectorNotificationPush) => string>
> = {
  entry: (push) => `The push goes to their devices through the entry ${entryName(push)}.`,
  outbox: () => "The push is kept in the local outbox; no device gets it.",
  none: () => "No push is sent: the application has no push entry.",
};

/**
 * The sentences of the confirmation: who gets the test and what happens on each channel.
 * @param notification - The notification.
 * @param userId - The user the test is for.
 * @returns One to three sentences.
 */
export function sendDescription(
  { id, channels, push }: Pick<InspectorNotification, "id" | "channels" | "push">,
  userId: string,
): string {
  return [
    `${userId} gets ${id} as a handler would send it, by their own preferences.`,
    ...(channels.includes("inbox") ? ["The inbox item is stored in the database."] : []),
    ...(push === null ? [] : [PUSH_SENDS[push.destination](push)]),
  ].join(" ");
}

/**
 * What became of each channel of a test send.
 * @param sent - The bridge's answer.
 * @param notification - The notification that was sent.
 * @returns A sentence per channel the notification uses, and none for the other.
 */
export function sentTexts(
  sent: Pick<InspectorNotificationSent, "inbox" | "push">,
  { channels, push }: Pick<InspectorNotification, "channels" | "push">,
): { readonly inbox?: string; readonly push?: string } {
  const inbox = sent.inbox === "stored" ? "Stored" : "Not stored: the user turned it off";
  return {
    ...(channels.includes("inbox") ? { inbox } : {}),
    ...(push === null ? {} : { push: sentPushText(sent.push, push) }),
  };
}

function sentPushText(
  state: InspectorNotificationSent["push"],
  push: InspectorNotificationPush,
): string {
  if (state === "off") return "Not sent: the user has push turned off";
  const isLocal = push.destination === "outbox";
  if (state === "noDevice" && !isLocal) return "Not sent: the user has no device";

  const wait = push.after === null ? "" : `; it leaves after ${push.after}`;
  const device = state === "noDevice" ? ", for no device" : "";
  return `${isLocal ? "Queued for the outbox" : "Queued"}${device}${wait}`;
}

/**
 * The chosen language while the application still writes in it; a reload can remove one.
 * @param notification - The notification, as it was last read.
 * @param chosen - The language of the select; empty when none was chosen.
 * @returns The language, or the empty choice.
 */
export function knownLocale(
  { locales }: Pick<InspectorNotification, "locales">,
  chosen: string,
): string {
  return locales.includes(chosen) ? chosen : "";
}

/**
 * The input fields the application refused, as messages the form shows at them.
 * @param error - The failure of a preview or a test send.
 * @returns A message per field, which begins with the field's name; none for any other failure.
 */
export function inputProblems(error: unknown): readonly string[] {
  const { code, issues = [] } = actionCause(error) ?? {};
  if (code !== "validation") return [];
  return issues.map(({ path: [field, ...rest], code: issue }) => {
    const problem = issue === "validation" ? "does not match the schema" : issueWords(issue);
    const inside = rest.length === 0 ? "" : ` at ${rest.join(".")}`;
    return `${field ?? "The input"} was refused${inside}: ${lowerFirst(problem)}.`;
  });
}

const FAILURES: Readonly<Record<string, string>> = {
  RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE:
    "The push is larger than a provider accepts. Shorten its text, data or provider fields.",
  RELKIT_INSPECTOR_ACTION_UNSUPPORTED:
    "This application has no notifications service: export defineNotificationsService() from a service.ts.",
};

/**
 * Puts the failure of a notification request into words.
 * @param error - Thrown request failure.
 * @returns A sentence, with the code when the page knows it.
 */
export function notificationFailure(error: unknown): string {
  if (inputProblems(error).length > 0) return "The input does not match the notification's schema.";
  const known = error instanceof InspectorApiError ? FAILURES[error.code] : undefined;
  return known ?? actionFailure(error);
}

function lowerFirst(text: string): string {
  return `${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}
