/** RelKit's message as FCM's, with the notification's own fields laid over it. */
import type { JsonValue } from "relkit/contracts";
import type { PushMessage } from "relkit/notifications/provider";
import type { FcmFields } from "../message.types.js";
import { base64Url } from "./base64-url.js";
import { isObject } from "./http.js";

type JsonObject = Readonly<Record<string, JsonValue>>;

/** The field that names who gets the message. */
export type FcmReceiver =
  | { readonly token: string }
  | { readonly fid: string }
  | { readonly topic: string }
  | { readonly condition: string };

/** Four weeks: https://firebase.google.com/docs/cloud-messaging/customize-messages/setting-message-lifespan */
const MAX_TTL_SECONDS = 2_419_200;
/** https://firebase.google.com/docs/cloud-messaging/understand-delivery */
const ANALYTICS_LABEL = /^[a-zA-Z0-9\-_.~%]{1,50}$/u;
/** What `apns-collapse-id` holds: 64 bytes, here of visible ASCII, since it is a header.
 * https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns */
const APNS_COLLAPSE_ID = /^[\x21-\x7e]{1,64}$/u;
/** What the header `Topic` of a push service holds: https://www.rfc-editor.org/rfc/rfc8030#section-5.4 */
const WEB_TOPIC = /^[A-Za-z0-9\-_]{1,32}$/u;

const URGENCY = {
  passive: { android: "NORMAL", apns: "5", level: "passive", web: "low" },
  active: { android: "HIGH", apns: "10", level: "active", web: "normal" },
  timeSensitive: { android: "HIGH", apns: "10", level: "time-sensitive", web: "high" },
} as const satisfies Readonly<Record<PushMessage["urgency"], Readonly<Record<string, string>>>>;

/**
 * Builds the body of a send. A field of `provider` wins over the adapter's, `raw` wins over both,
 * and the receiver over everything.
 * @param message - The message.
 * @param receiver - Who gets it.
 * @param now - The time, in milliseconds.
 * @returns FCM's `Message`.
 */
export async function fcmMessage(
  message: PushMessage<FcmFields>,
  receiver: FcmReceiver,
  now: number,
): Promise<JsonObject> {
  const { raw = {}, ...fields } = message.provider ?? {};
  const authored = overlay(fields as JsonObject, raw);
  const { android, ...others } = await builtMessage(message, now);
  // FCM refuses a message that has both forms of the Android options.
  const built = Object.hasOwn(authored, "android_v2") ? others : { ...others, android };

  const {
    name: _name,
    token: _token,
    fid: _fid,
    topic: _topic,
    condition: _condition,
    ...rest
  } = overlay(built, authored);
  return { ...rest, ...receiver };
}

async function builtMessage(
  message: PushMessage<FcmFields>,
  now: number,
): Promise<JsonObject & { readonly android: JsonObject }> {
  const { title, body, url, imageUrl, collapseKey, notification: name } = message;
  const urgency = URGENCY[message.urgency];
  const ttl = Math.min(Math.max(Math.floor(message.ttlSeconds), 0), MAX_TTL_SECONDS);
  const data = { ...message.data, ...(url === undefined ? {} : { url }) };
  const keys = collapseKey === undefined ? undefined : await collapseKeys(collapseKey);

  return {
    notification: {
      title,
      ...(body === undefined ? {} : { body }),
      ...(imageUrl === undefined ? {} : { image: imageUrl }),
    },
    ...(Object.keys(data).length === 0 ? {} : { data }),
    android: {
      priority: urgency.android,
      ttl: `${ttl}s`,
      ...(keys === undefined
        ? {}
        : { collapse_key: keys.android, notification: { tag: keys.android } }),
    },
    apns: {
      headers: {
        "apns-priority": urgency.apns,
        "apns-expiration": String(Math.floor(now / 1_000) + ttl),
        ...(keys === undefined ? {} : { "apns-collapse-id": keys.apns }),
      },
      payload: { aps: { "interruption-level": urgency.level } },
    },
    webpush: {
      headers: {
        Urgency: urgency.web,
        TTL: String(ttl),
        ...(keys === undefined ? {} : { Topic: keys.web }),
      },
      // FCM refuses a link that is not https.
      ...(url?.startsWith("https:") === true ? { fcm_options: { link: url } } : {}),
    },
    ...(ANALYTICS_LABEL.test(name) ? { fcm_options: { analytics_label: name } } : {}),
  };
}

/** Where a header cannot hold the key, a hash of it still tells two keys apart. */
async function collapseKeys(key: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  const hash = base64Url(new Uint8Array(digest)).slice(0, 32);
  return {
    android: key,
    apns: APNS_COLLAPSE_ID.test(key) ? key : hash,
    web: WEB_TOPIC.test(key) ? key : hash,
  };
}

/** Lays one object over another: an object is merged, and anything else is replaced. */
function overlay(under: JsonObject, over: JsonObject): JsonObject {
  const merged = Object.entries(over).map(([name, value]) => {
    const below = Object.hasOwn(under, name) ? under[name] : undefined;
    return [name, isJsonObject(below) && isJsonObject(value) ? overlay(below, value) : value];
  });
  return { ...under, ...Object.fromEntries(merged) };
}

function isJsonObject(value: JsonValue | undefined): value is JsonObject {
  return isObject(value);
}
