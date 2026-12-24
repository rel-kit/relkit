/** The texts of one send, each written once for a channel and a language. */
import { renderNotification, type RenderedNotification } from "../client-content.js";
import type {
  NotificationChannel,
  NotificationDescriptorAny,
} from "../define-notification.types.js";

/** Gives the text of a channel in a language. */
export type SendTexts = (channel: NotificationChannel, locale: string) => RenderedNotification;

/** What is sent. */
export interface TextSource {
  readonly name: string;
  readonly notification: NotificationDescriptorAny;
  /** The validated input. */
  readonly input: unknown;
  /** The language the client wrote in. */
  readonly locale: string;
  /** What the client wrote, by channel. */
  readonly written: Readonly<Partial<Record<NotificationChannel, RenderedNotification>>>;
}

/**
 * Keeps the texts of a send, starting from those the client wrote.
 * @param source - The notification, its input and the client's texts.
 * @returns A function that writes a text when it is first asked for.
 */
export function textsOf(source: TextSource): SendTexts {
  const { name, notification, input, locale: first, written } = source;
  const texts = new Map(
    Object.entries(written).map(([channel, text]) => [`${channel} ${first}`, text]),
  );
  return (channel, locale) => {
    const key = `${channel} ${locale}`;
    const text =
      texts.get(key) ?? renderNotification(name, notification, input, { locale, channel });
    texts.set(key, text);
    return text;
  };
}
