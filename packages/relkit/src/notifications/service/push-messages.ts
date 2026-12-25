/**
 * The messages of one send, each written once for a language. A provider that picks the language of
 * each user gets one message with every language in it (design D24); its link, its picture and its
 * data have one value there, those of the default language.
 */
import type { ConfiguredPushEntry } from "../configured-push.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import type { NotificationsProps } from "./options.js";
import {
  MAX_MESSAGE_BYTES,
  pushMessageOf,
  pushOptionsOf,
  type StoredPushMessage,
} from "./push-message.js";
import type { SendTexts } from "./send-texts.js";

/** What the messages are written from. */
export interface MessageSource {
  readonly name: string;
  readonly notification: NotificationDescriptorAny;
  readonly input: unknown;
  /** The language the send names. */
  readonly locale: string | undefined;
  readonly texts: SendTexts;
  readonly entry: ConfiguredPushEntry | undefined;
  readonly props: NotificationsProps;
  /** The most bytes of a message; without it, those of one to a device or a user. */
  readonly maxBytes?: number | undefined;
}

/** The messages of a send. */
export interface PushMessages {
  /** For a receiver whose language RelKit does not know. */
  readonly own: StoredPushMessage;
  /** For a device, in one language. */
  readonly inLocale: (locale: string) => StoredPushMessage;
}

/**
 * Writes the messages of a send. The one for an unknown language is written at once, so that a
 * notification that is too large fails when nobody has a device too.
 * @param source - The notification, its input and the entry that sends it.
 * @returns The message for an unknown language, and a function for a known one.
 * @throws A coded error for a push that no provider would take.
 */
export function pushMessagesOf(source: MessageSource): PushMessages {
  const { name, notification, input, texts, entry, props } = source;
  const options = pushOptionsOf(name, notification, input, entry);
  const maxBytes = source.maxBytes ?? MAX_MESSAGE_BYTES;
  const write = (locale: string, content = texts("push", locale)) =>
    pushMessageOf(name, notification, { content, locale, maxBytes }, options);

  const written = new Map<string, StoredPushMessage>();
  const inLocale = (locale: string) => {
    const message = written.get(locale) ?? write(locale);
    written.set(locale, message);
    return message;
  };
  const own = inLocale(source.locale ?? props.defaultLocale);
  if (source.locale !== undefined || entry?.behavior.languages !== true) return { own, inLocale };

  const { body: _, ...shared } = texts("push", props.defaultLocale);
  const others = props.locales
    .filter((locale) => locale !== props.defaultLocale)
    .map((locale) => {
      const { title, body } = texts("push", locale);
      const text = { title, ...(body === undefined ? {} : { body }) };
      write(locale, { ...shared, ...text });
      return [locale, text] as const;
    });
  const localized =
    others.length === 0
      ? {}
      : { locale: props.defaultLocale, localized: Object.fromEntries(others) };
  return { own: { ...own, ...localized }, inLocale };
}
