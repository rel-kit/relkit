/** The texts of a push by language, in the codes OneSignal has, and `en` that it always needs. */
import { afterAll, beforeAll, expect, test } from "vitest";
import { sent } from "./fixture.js";
import { startOneSignalStub, type OneSignalStub } from "./onesignal-stub.js";

let stub: OneSignalStub;
beforeAll(async () => {
  stub = await startOneSignalStub();
});
afterAll(() => stub.stop());

const ENGLISH = { title: "Shipped", body: "On its way" };
const ARABIC = { title: "تم الشحن", body: "في الطريق" };
const FRENCH = { title: "Expédié", body: "En route" };

test("two locales are both maps in both languages", async () => {
  const request = await sent(stub, { ...ENGLISH, locale: "en", localized: { ar: ARABIC } });

  expect(request.headings).toEqual({ en: "Shipped", ar: "تم الشحن" });
  expect(request.contents).toEqual({ en: "On its way", ar: "في الطريق" });
});

test("a default locale that is not English keeps its own language beside the English text", async () => {
  const request = await sent(stub, { ...ARABIC, locale: "ar", localized: { en: ENGLISH } });

  expect(request.headings).toEqual({ ar: "تم الشحن", en: "Shipped" });
});

test("without English, the text of the default locale is the one under en", async () => {
  const request = await sent(stub, { ...ARABIC, locale: "ar", localized: { fr: FRENCH } });

  expect(request.headings).toEqual({ ar: "تم الشحن", fr: "Expédié", en: "تم الشحن" });
});

test("a send in one language is the text under en", async () => {
  expect((await sent(stub, ARABIC)).headings).toEqual({ en: "تم الشحن" });
});

test.each([
  ["en-GB", "en"],
  ["zh-CN", "zh-Hans"],
  ["zh-Hant-HK", "zh-Hant"],
  ["zh-TW", "zh-Hant"],
  ["pt_BR", "pt"],
  ["no", "nb"],
])("the locale %s is OneSignal's %s", async (locale, code) => {
  const { headings } = await sent(stub, { ...ARABIC, localized: { [locale]: FRENCH } });

  expect(headings).toHaveProperty(code, "Expédié");
});

test("a language OneSignal does not know is left out, for it refuses the message", async () => {
  const { headings } = await sent(stub, { ...ENGLISH, localized: { tlh: FRENCH, sw: FRENCH } });

  expect(headings).toEqual({ en: "Shipped" });
});

test("a locale that is a code itself comes before a region of it", async () => {
  const { headings } = await sent(stub, {
    ...ARABIC,
    localized: { "en-GB": FRENCH, en: ENGLISH },
  });

  expect(headings).toEqual({ en: "Shipped" });
});

test("a language without a body has its title there, so that both maps have it", async () => {
  const request = await sent(stub, { ...ENGLISH, localized: { fr: { title: "Expédié" } } });

  expect(request.headings).toEqual({ en: "Shipped", fr: "Expédié" });
  expect(request.contents).toEqual({ en: "On its way", fr: "Expédié" });
});
