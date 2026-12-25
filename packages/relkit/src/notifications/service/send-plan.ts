/**
 * What a send stores, worked out before it stores anything (design D6): which channels reach each
 * user, in which language, and each push. It reads the choices and the devices of all users in a
 * number of statements that a send of 500 users bounds.
 */
import {
  pushEntriesOf,
  pushEntryFor,
  pushesStayLocal,
  type ConfiguredPushEntry,
} from "../configured-push.js";
import type { NotificationReceipt } from "../client.types.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import type { InferOutput } from "../../schema/index.js";
import type { acceptInput } from "./accept-input.js";
import { CHANNELS, reachesUser, usesChannel } from "./choices.js";
import type { ServiceTables } from "./context.js";
import { writtenLocale } from "./languages.js";
import type { NotificationsProps } from "./options.js";
import { planPushes, type PushPlan } from "./push-plan.js";
import { textsOf, type SendTexts } from "./send-texts.js";
import type { ItemRecipient } from "./store-items.js";
import { devicesByUser } from "./user-devices.js";

/** A send as `accept` gets it. */
export type AcceptedSend = InferOutput<typeof acceptInput>;

/** What the send is planned with. */
export interface SendSetup {
  readonly notification: NotificationDescriptorAny;
  readonly props: NotificationsProps;
  /** What the mounting call keeps for the service. */
  readonly settings: object | undefined;
}

/** One user of a send, in the order the send names them. */
export interface PlannedRecipient extends ItemRecipient {
  readonly push: NotificationReceipt["channels"]["push"];
}

/** A send, ready to be stored. */
export interface SendPlan {
  readonly recipients: readonly PlannedRecipient[];
  readonly pushes: PushPlan;
}

const NO_PUSHES: PushPlan = { connection: undefined, byUser: new Map(), reached: new Set() };

/**
 * Plans a send.
 * @param database - The service's tables.
 * @param send - What the client passed.
 * @param setup - The notification, and the options and push entries of the application.
 * @returns The rows and pushes to store.
 * @throws A coded error for a text or a push that cannot be sent.
 */
export async function planSend(
  database: ServiceTables,
  send: AcceptedSend,
  { notification, props, settings }: SendSetup,
): Promise<SendPlan> {
  const { notification: name, users, input, locale } = send;
  const choices = await database.preferences.findMany({
    where: { notification: name, userId: { $in: users } },
    limit: users.length * CHANNELS.length,
  });
  const reaches = (channel: (typeof CHANNELS)[number]) =>
    new Set(users.filter((userId) => reachesUser(notification, channel, userId, choices)));
  const inbox = reaches("inbox");
  const pushed = reaches("push");

  const { push } = notification.channels;
  const entry = push === undefined ? undefined : pushEntryFor(settings, push);
  const readsDevices = needsDevices(locale, entry, pushEntriesOf(settings));
  const devices = readsDevices ? await devicesByUser(database, users) : new Map<string, never[]>();
  const texts = sendTextsOf(send, { notification, props });
  const pushes =
    push === undefined
      ? NO_PUSHES
      : planPushes({
          name,
          notification,
          input,
          locale,
          texts,
          users: [...pushed],
          devices,
          entry,
          outbox: pushesStayLocal(settings),
          props,
        });

  // The row holds what the inbox shows; a push alone leaves its own text there.
  const shown = CHANNELS.find((channel) => usesChannel(notification, channel)) ?? "inbox";
  const stateOf = (userId: string) => {
    if (!pushed.has(userId)) return "off";
    return pushes.reached.has(userId) ? "queued" : "noDevice";
  };
  return {
    recipients: users.map((userId) => ({
      userId,
      inbox: inbox.has(userId),
      push: stateOf(userId),
      content: texts(shown, locale ?? writtenLocale(devices.get(userId)?.[0]?.locale, props)),
    })),
    pushes,
  };
}

/**
 * The texts of a send, starting from those the client wrote.
 * @param send - What the client passed.
 * @param setup - The notification and the options of the application.
 * @returns A function that gives the text of a channel in a language.
 */
export function sendTextsOf(
  { notification: name, input, locale, texts }: AcceptedSend,
  { notification, props }: Pick<SendSetup, "notification" | "props">,
): SendTexts {
  const first = locale ?? props.defaultLocale;
  return textsOf({ name, notification, input, locale: first, written: texts });
}

/**
 * Whether a send reads devices: to push to them, or to find the language of a user, which is that
 * of the device seen last. A provider that holds the devices itself leaves none to read.
 */
function needsDevices(
  locale: string | undefined,
  entry: ConfiguredPushEntry | undefined,
  entries: readonly ConfiguredPushEntry[],
): boolean {
  if (entry !== undefined) return entry.behavior.targets === "device";
  return locale === undefined && entries.some(({ behavior }) => behavior.targets === "device");
}
