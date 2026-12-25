/** RelKit's message as OneSignal's request, with the notification's own fields laid over it. */
import type { JsonValue } from "relkit/contracts";
import type { PushMessage, PushTarget } from "relkit/notifications/provider";
import type { OneSignalAudience, OneSignalFields } from "../message.types.js";
import { groupTag, MEMBER } from "./group-tag.js";
import { isObject } from "./http.js";
import { languageMaps } from "./languages.js";

type JsonObject = Readonly<Record<string, JsonValue>>;

/** Who gets the message, in the fields of OneSignal's request. */
export type OneSignalReceiver = JsonObject;

/** What the adapter sets whatever a notification says. */
export interface OneSignalEnvelope {
  readonly appId: string;
  readonly idempotencyKey: string;
  readonly receiver: OneSignalReceiver;
}

const WAYS = [
  "included_segments",
  "filters",
  "include_aliases",
  "include_subscription_ids",
] as const;
const TARGETING: ReadonlySet<string> = new Set([...WAYS, "excluded_segments"]);

/** Four weeks: https://documentation.onesignal.com/reference/push-notification */
const MAX_TTL_SECONDS = 2_419_200;
/** https://documentation.onesignal.com/reference/push-notification */
const MAX_NAME = 128;
/** Of `collapse_id` and `web_push_topic`: https://documentation.onesignal.com/docs/en/push */
const MAX_COLLAPSE_BYTES = 64;

const URGENCY = {
  passive: { priority: 5, level: "passive" },
  active: { priority: 10, level: "active" },
  timeSensitive: { priority: 10, level: "time_sensitive" },
} as const satisfies Readonly<Record<PushMessage["urgency"], object>>;

/** Fields that name a receiver, those of OneSignal's older API too, or that the adapter sets. */
const OWNED =
  /^(?:app_ids?|target_channel|idempotency_key|external_id|filters|tags|email_to|include_.*|included_.*|exclude_.*|excluded_.*)$/u;

/**
 * Names the receiver of a send.
 * @param target - The user, the group or the audience.
 * @param groupPrefix - The entry's prefix.
 * @returns The fields, or undefined for a device, which OneSignal holds itself, and for an audience
 *   that has not one way of targeting.
 */
export async function receiverOf(
  target: PushTarget<OneSignalAudience>,
  groupPrefix: string,
): Promise<OneSignalReceiver | undefined> {
  if (target.kind === "device") return undefined;
  if (target.kind === "user") return { include_aliases: { external_id: [target.userId] } };
  const { audience } = target;
  if ("group" in audience) {
    const key = await groupTag(groupPrefix, audience.group);
    return { filters: [{ field: "tag", key, relation: "=", value: MEMBER }] };
  }
  const { provider } = audience;
  const ways = WAYS.filter((way) => provider[way] !== undefined);
  if (ways.length !== 1) return undefined;
  const named = Object.entries(provider).filter(([field]) => TARGETING.has(field));
  return Object.fromEntries(named) as JsonObject;
}

/**
 * Builds the body of a send. A field of `provider` wins over the adapter's, `raw` wins over both,
 * and the receiver over everything.
 * @param message - The message.
 * @param envelope - The app, the key against repeats and the receiver.
 * @returns The request.
 */
export async function oneSignalRequest(
  message: PushMessage<OneSignalFields>,
  { appId, idempotencyKey, receiver }: OneSignalEnvelope,
): Promise<JsonObject> {
  const { raw = {}, ...fields } = message.provider ?? {};
  const authored = overlay(fields as JsonObject, raw);
  const built = await builtRequest(message);
  // OneSignal shows a text beside a template in place of the template's.
  const texts = Object.hasOwn(authored, "template_id") ? {} : languageMaps(message);

  const laid = overlay({ ...texts, ...built }, authored);
  return {
    ...Object.fromEntries(Object.entries(laid).filter(([field]) => !OWNED.test(field))),
    app_id: appId,
    target_channel: "push",
    idempotency_key: idempotencyKey,
    ...receiver,
  };
}

async function builtRequest(message: PushMessage<OneSignalFields>): Promise<JsonObject> {
  const { url, imageUrl, data, collapseKey, notification } = message;
  const { priority, level } = URGENCY[message.urgency];
  const collapse = collapseKey === undefined ? undefined : await collapseId(collapseKey);
  const image = imageUrl === undefined ? undefined : literalUrl(imageUrl);
  return {
    ...(image === undefined
      ? {}
      : { big_picture: image, chrome_web_image: image, ios_attachments: { image } }),
    ...(url === undefined ? {} : { url: literalUrl(url) }),
    ...(Object.keys(data).length === 0 ? {} : { data }),
    priority,
    ios_interruption_level: level,
    ...(collapse === undefined ? {} : { collapse_id: collapse, web_push_topic: collapse }),
    ttl: Math.min(Math.max(Math.floor(message.ttlSeconds), 0), MAX_TTL_SECONDS),
    name: notification.slice(0, MAX_NAME),
  };
}

/** Where OneSignal cannot hold the key, a hash of it still tells two keys apart. */
async function collapseId(key: string): Promise<string> {
  const bytes = new TextEncoder().encode(key);
  if (bytes.byteLength <= MAX_COLLAPSE_BYTES) return key;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The same address without a brace, which OneSignal would read as its template language. */
function literalUrl(url: string): string {
  return url.replaceAll("{", "%7B").replaceAll("}", "%7D");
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
