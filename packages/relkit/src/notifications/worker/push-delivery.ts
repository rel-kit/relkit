/**
 * One push on its way out (Labs, design D8): the second look, and the message as an adapter gets it.
 */
import { Clock, Effect, Ref } from "effect";
import type { StoredPushMessage } from "../service/push-message.js";
import { checkPush } from "./delivery-check.js";
import type {
  ClaimedDelivery,
  OutgoingPush,
  PreparedDelivery,
  PushConnection,
} from "./delivery.types.js";
import { logUrlLost } from "./worker-log.js";

/** Shorter values are words of any sentence, and taking them out would leave it unreadable. */
const MIN_PRIVATE = 6;

/**
 * Makes the function that prepares the pushes of one connection.
 * @param connection - The entry.
 * @returns The function. It says once that the links of the entry open nothing.
 */
export const makePushPreparation = Effect.fn("NotificationsWorker.pushPreparation")(function* (
  connection: PushConnection,
) {
  const urlReported = yield* Ref.make(false);

  return Effect.fn("NotificationsWorker.preparePush")(function* (delivery: ClaimedDelivery) {
    const now = new Date(yield* Clock.currentTimeMillis);
    const checked = yield* checkPush(connection, delivery, now);
    if (checked.kind === "end") return checked satisfies PreparedDelivery as PreparedDelivery;

    const { message, urlLost } = yield* messageFor(connection, delivery, checked.message);
    if (urlLost && !(yield* Ref.getAndSet(urlReported, true))) yield* logUrlLost(connection.key);
    const { target, addressHash } = checked;
    const { userId, deviceId } = delivery;
    const push: OutgoingPush = { message, target, userId, deviceId };
    const prepared: PreparedDelivery = {
      kind: "call",
      call: {
        make: (context) => connection.deliver(push, context),
        privateValues: privateValuesOf(push),
        notification: message.notification,
        ...(deviceId === null || addressHash === undefined
          ? {}
          : { device: { id: deviceId, addressHash } }),
      },
    };
    return prepared;
  });
});

/**
 * The message as an adapter gets it.
 * @param connection - The entry, whose `appUrl` a relative address is opened under.
 * @param delivery - The claimed delivery.
 * @param stored - What the send wrote.
 * @returns The message, and whether its address was left out for want of an `appUrl`.
 */
const messageFor = Effect.fn("NotificationsWorker.message")(function* (
  { appUrl, outbox }: PushConnection,
  { id, expiresAt }: ClaimedDelivery,
  { url, ...stored }: StoredPushMessage,
) {
  const now = yield* Clock.currentTimeMillis;
  const left = expiresAt === null ? 0 : Math.floor((expiresAt.getTime() - now) / 1_000);
  const opened = url === undefined ? undefined : absoluteUrl(url, appUrl);
  // The outbox shows what `content` wrote; no device opens it.
  const shown = outbox ? (opened ?? url) : opened;
  const message: OutgoingPush["message"] = {
    ...stored,
    id,
    ttlSeconds: Math.max(left, 1),
    ...(shown === undefined ? {} : { url: shown }),
  };
  return { message, urlLost: url !== undefined && shown === undefined };
});

function absoluteUrl(url: string, appUrl: string | undefined): string | undefined {
  if (URL.canParse(url)) return url;
  return URL.canParse(url, appUrl) ? new URL(url, appUrl).href : undefined;
}

function privateValuesOf({ message, target, userId }: OutgoingPush): readonly string[] {
  const { title, body, url, imageUrl, collapseKey, data, localized, provider } = message;
  const texts = [title, body, url, imageUrl, collapseKey, data, localized, provider];
  const receiver = target?.kind === "device" ? target.address : target;
  return [userId, ...textsIn([...texts, receiver])].filter(({ length }) => length >= MIN_PRIVATE);
}

/** Every text and number in a value, however deep; the names of its fields are not of a user. */
function textsIn(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  if (typeof value === "number") return [String(value)];
  return value !== null && typeof value === "object" ? Object.values(value).flatMap(textsIn) : [];
}
