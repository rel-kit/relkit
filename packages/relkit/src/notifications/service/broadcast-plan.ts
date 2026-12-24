/**
 * What a broadcast stores (design D22): one row under no user, and one push for the audience, however
 * many it reaches. No device is read and no choice asked: the provider knows who is in the audience.
 */
import { pushEntryFor, pushesStayLocal, type ConfiguredPushEntry } from "../configured-push.js";
import { NotificationRecipientsError } from "../runtime-errors.js";
import type { SentAudience } from "./accept-input.js";
import { pushMessagesOf } from "./push-messages.js";
import { connectionOf } from "./push-plan.js";
import { sendTextsOf, type AcceptedSend, type SendPlan, type SendSetup } from "./send-plan.js";

/** The user a broadcast is stored under. No user has this ID, and a repeated key finds it. */
export const NO_USER = "";

/**
 * Plans a broadcast.
 * @param send - What the client passed.
 * @param audience - Who it is for.
 * @param setup - The notification, and the options and push entries of the application.
 * @returns The row and the push to store.
 * @throws A coded error for a push that cannot be sent, or an audience its entry cannot send to.
 */
export function planBroadcast(
  send: AcceptedSend,
  audience: SentAudience,
  setup: SendSetup,
): SendPlan {
  const { notification: name, input, locale } = send;
  const { notification, props, settings } = setup;
  const { push } = notification.channels;
  const entry = push === undefined ? undefined : pushEntryFor(settings, push);
  const lacks = entry === undefined ? undefined : lackOf(entry, audience);
  if (lacks !== undefined) throw new NotificationRecipientsError(name, lacks, "audience");

  const texts = sendTextsOf(send, setup);
  const maxBytes = entry?.behavior.audiences?.maxBytes;
  const { own } = pushMessagesOf({
    name,
    notification,
    input,
    locale,
    texts,
    entry,
    props,
    maxBytes,
  });
  const target = { kind: "audience", audience } as const;
  return {
    recipients: [
      {
        userId: NO_USER,
        inbox: false,
        push: entry === undefined ? "noDevice" : "queued",
        content: texts("push", locale ?? props.defaultLocale),
      },
    ],
    pushes: {
      connection: connectionOf(entry, pushesStayLocal(settings)),
      byUser: new Map([[NO_USER, [{ deviceId: null, target, message: own }]]]),
      reached: new Set(entry === undefined ? [] : [NO_USER]),
    },
  };
}

/** What the entry's adapter cannot do for the audience; a group is known only here. */
function lackOf(
  { key, behavior }: ConfiguredPushEntry,
  audience: SentAudience,
): string | undefined {
  if (behavior.audiences === undefined)
    return `an audience, and providers.push.${key} sends to none`;
  if ("group" in audience && behavior.groups !== true)
    return `a group, and providers.push.${key} keeps none`;
  return undefined;
}
