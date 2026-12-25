/**
 * The languages of a push (design D24): a provider that picks the language of each user gets them all
 * in one message, any other one gets the language of the send.
 */
import { describe, expect, test, vi } from "vitest";
import { defineNotification } from "../../src/app/notifications.js";
import type { ConfiguredPushEntry } from "../../src/notifications/configured-push.js";
import type { NotificationDescriptorAny } from "../../src/notifications/define-notification.types.js";
import { pushMessagesOf } from "../../src/notifications/service/push-messages.js";
import { s } from "../../src/schema/index.js";

const herald: ConfiguredPushEntry = {
  key: "users",
  adapter: "herald",
  behavior: { targets: "user", languages: true },
};
const TITLES = { en: "Shipped", ar: "تم الشحن", fr: "Expédié" } as const;
type Locale = keyof typeof TITLES;

/** The messages of a notification that writes these languages. */
function messagesOf({
  locales = ["en", "ar", "fr"],
  defaultLocale = "en",
  locale = undefined as string | undefined,
  entry = herald,
  bodies = {} as Partial<Record<Locale, string>>,
  maxBytes = undefined as number | undefined,
} = {}) {
  const notification = defineNotification({
    input: s.object({}),
    content: () => ({ title: "Text" }),
    channels: { push: true },
  }) as unknown as NotificationDescriptorAny;
  const texts = vi.fn((_channel: string, written: string) => ({
    title: TITLES[written as Locale],
    url: `/${written}/orders/1`,
    ...(bodies[written as Locale] === undefined ? {} : { body: bodies[written as Locale] }),
  }));
  const messages = pushMessagesOf({
    name: "orders.shipped",
    notification,
    input: {},
    locale,
    texts: texts as never,
    entry,
    props: {
      inbox: { live: false, retention: "90 days" },
      devices: { staleAfter: "270 days" },
      defaultLocale,
      locales,
    } as never,
    maxBytes,
  });
  return { messages, texts };
}

describe("a provider that picks the language", () => {
  test("gets the default one, and the title and body of the others beside it", () => {
    const { messages } = messagesOf({ bodies: { ar: "في الطريق" } });
    expect(messages.own).toMatchObject({
      title: "Shipped",
      url: "/en/orders/1",
      localized: { ar: { title: "تم الشحن", body: "في الطريق" }, fr: { title: "Expédié" } },
    });
  });

  test("gets another default language with its locale, or nobody could be given it", () => {
    const { own } = messagesOf({ defaultLocale: "ar" }).messages;
    expect(own).toMatchObject({ title: "تم الشحن", locale: "ar" });
    expect(Object.keys(own.localized ?? {})).toEqual(["en", "fr"]);
  });

  test("gets one language when the send names it, and content runs for no other", () => {
    const { messages, texts } = messagesOf({ locale: "ar" });
    expect(messages.own.title).toBe("تم الشحن");
    expect(messages.own).not.toHaveProperty("localized");
    expect(messages.own).not.toHaveProperty("locale");
    expect(new Set(texts.mock.calls.map(([, locale]) => locale))).toEqual(new Set(["ar"]));
  });

  test("gets no others when the service writes one language", () => {
    expect(messagesOf({ locales: ["en"] }).messages.own).not.toHaveProperty("localized");
  });
});

test("any other provider gets the default language alone", () => {
  const { languages: _, ...behavior } = herald.behavior;
  const { messages, texts } = messagesOf({ entry: { ...herald, behavior } });
  expect(messages.own).not.toHaveProperty("localized");
  expect(texts.mock.calls.map(([, locale]) => locale)).toEqual(["en"]);
});

test("each language has the limit for itself, and the refused one is named", () => {
  const long = "x".repeat(2_500);
  expect(() => messagesOf({ bodies: { en: long, ar: long, fr: long } })).not.toThrow();
  const refused = () => messagesOf({ bodies: { fr: "x".repeat(3_100) } });
  expect(refused).toThrow(/The push of orders\.shipped in fr has 3\d{3} bytes and may have 3000/u);
  expect(() => messagesOf({ bodies: { ar: "x".repeat(1_600) }, maxBytes: 1_500 })).toThrow(
    /in ar has 1\d{3} bytes and may have 1500/u,
  );
});
