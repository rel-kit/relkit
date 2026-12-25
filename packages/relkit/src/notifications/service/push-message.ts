/**
 * The message a delivery keeps until its push leaves (design D6 and D21): the text, the options of
 * `channels.push` that are functions of the input, and nothing about the receiver.
 */
import type { JsonValue } from "../../contracts/index.js";
import type { RenderedNotification } from "../client-content.js";
import type { ConfiguredPushEntry } from "../configured-push.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import type { PushMessage } from "../provider.types.js";
import {
  NotificationContentError,
  NotificationPayloadTooLargeError,
  NotificationProviderOptionError,
} from "../runtime-errors.js";

/** The most bytes of a push to one device or user. FCM takes 4,096 with the adapter's fields. */
export const MAX_MESSAGE_BYTES = 3_000;

type ProviderFields = Readonly<Record<string, JsonValue>>;

/**
 * A stored message. The worker adds what it knows only when the push leaves: the ID of the
 * delivery and the seconds that are left. `url` is as `content` wrote it.
 */
export type StoredPushMessage = Omit<PushMessage<ProviderFields>, "id" | "ttlSeconds">;

/** The options of a push that a send works out once, whatever the language. */
export type PushOptions = Pick<StoredPushMessage, "collapseKey" | "provider">;

/** A text as `content` wrote it. */
export interface WrittenText {
  readonly content: RenderedNotification;
  readonly locale: string;
  /** The most bytes of its message. */
  readonly maxBytes: number;
}

/**
 * Works out the options of a push from the input.
 * @param name - The notification's name, for a failure.
 * @param notification - The notification.
 * @param input - The validated input.
 * @param entry - The entry that sends it; undefined where the application has none.
 * @returns The options the notification has.
 * @throws NotificationContentError when an option throws or returns what cannot be stored;
 *   NotificationProviderOptionError for a field that RelKit sets.
 */
export function pushOptionsOf(
  name: string,
  notification: NotificationDescriptorAny,
  input: unknown,
  entry: ConfiguredPushEntry | undefined,
): PushOptions {
  const { collapseKey: keyOf, provider: authored } = notification.channels.push ?? {};
  const collapseKey =
    keyOf === undefined ? undefined : optionOf(name, "collapseKey", () => keyOf(input));
  if (collapseKey !== undefined && typeof collapseKey !== "string")
    throw new NotificationContentError(name, "push", "It is not text", "collapseKey");

  const provider = optionOf(name, "provider", () =>
    storable(typeof authored === "function" ? authored(input) : authored),
  );
  if (provider !== undefined && !isRecord(provider))
    throw new NotificationContentError(name, "push", "It is not an object", "provider");
  const owned = entry?.behavior.ownedFields?.find(
    (field) => provider !== undefined && Object.hasOwn(provider, field),
  );
  if (owned !== undefined) throw new NotificationProviderOptionError(name, owned, entry!.key);
  return {
    ...(collapseKey === undefined ? {} : { collapseKey }),
    ...(provider === undefined ? {} : { provider }),
  };
}

/**
 * The message of a push in one language.
 * @param name - The notification's name.
 * @param notification - The notification.
 * @param text - What `content` wrote, the language it wrote in, and how large it may be.
 * @param options - The options worked out from the input.
 * @returns The message to store.
 * @throws NotificationPayloadTooLargeError when it has more bytes than a push service accepts.
 */
export function pushMessageOf(
  name: string,
  notification: NotificationDescriptorAny,
  { content, locale, maxBytes }: WrittenText,
  options: PushOptions,
): StoredPushMessage {
  const { title, body, url, imageUrl, data = {} } = content;
  const counted = JSON.stringify({ title, body, url, data, provider: options.provider });
  const bytes = new TextEncoder().encode(counted).byteLength;
  if (bytes > maxBytes)
    throw new NotificationPayloadTooLargeError(name, { locale, bytes, limit: maxBytes });
  return {
    title,
    ...(body === undefined ? {} : { body }),
    ...(url === undefined ? {} : { url }),
    ...(imageUrl === undefined ? {} : { imageUrl }),
    data,
    notification: name,
    urgency: notification.urgency,
    ...options,
  };
}

/** Works an option out. What it throws may quote the input, so only the error's name is kept. */
function optionOf<Value>(
  name: string,
  option: "collapseKey" | "provider",
  work: () => Value,
): Value {
  try {
    return work();
  } catch (cause) {
    const thrown = cause instanceof Error ? cause.name : "a value";
    throw new NotificationContentError(name, "push", `It threw ${thrown}`, option);
  }
}

/** The value as the database gives it back, so that what is checked is what is sent. */
function storable(value: unknown): unknown {
  const text = JSON.stringify(value) as string | undefined;
  return text === undefined ? undefined : JSON.parse(text);
}

function isRecord(value: unknown): value is ProviderFields {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
