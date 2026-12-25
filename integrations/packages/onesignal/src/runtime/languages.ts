/**
 * The text of a push in OneSignal's language maps. Both rules and the codes are those of
 * https://documentation.onesignal.com/docs/en/multi-language-messaging: `en` is always needed, for it
 * is what a user of any other language gets, and `headings` has the languages of `contents`.
 */
import type { PushMessage } from "relkit/notifications/provider";

const CODES = (
  "ar az bs bg ca zh-Hans zh-Hant hr cs da nl en et fi fr ka de el he hi hu id it ja ko lv lt ms " +
  "nb fa pl pt pa ro ru sr sk es sv th tr uk vi"
).split(" ");
const BY_LOCALE: ReadonlyMap<string, string> = new Map([
  ...CODES.map((code) => [code.toLowerCase(), code] as const),
  ["no", "nb"],
  ["zh", "zh-Hans"],
  ["zh-tw", "zh-Hant"],
  ["zh-hk", "zh-Hant"],
  ["zh-mo", "zh-Hant"],
]);

/** The two maps. A push without a body has its title as `contents`, which OneSignal needs. */
export type LanguageMaps = {
  readonly contents: Readonly<Record<string, string>>;
  readonly headings?: Readonly<Record<string, string>>;
};

interface Text {
  readonly title: string;
  readonly body?: string;
}

/**
 * Writes the maps. A language OneSignal does not know is left out.
 * @param message - The message, with its other languages.
 * @returns The maps, both with `en`.
 */
export function languageMaps(message: Omit<PushMessage, "provider">): LanguageMaps {
  const { title, body, locale, localized = {} } = message;
  const own: Text = body === undefined ? { title } : { title, body };
  const texts = textsByCode([
    ...(locale === undefined ? [] : [[locale, own] as const]),
    ...Object.entries(localized),
  ]);
  if (!texts.has("en")) texts.set("en", own);

  const written = [...texts];
  const titles = Object.fromEntries(written.map(([code, text]) => [code, literal(text.title)]));
  if (written.every(([, text]) => text.body === undefined)) return { contents: titles };
  return {
    headings: titles,
    contents: Object.fromEntries(
      written.map(([code, text]) => [code, literal(text.body ?? text.title)]),
    ),
  };
}

/** The first text of each code, where a locale that is a code itself comes before `en-GB`. */
function textsByCode(texts: readonly (readonly [string, Text])[]): Map<string, Text> {
  const isExact = ([locale]: readonly [string, Text]) => codeOf(locale) === locale;
  const byPreference = [...texts.filter(isExact), ...texts.filter((text) => !isExact(text))];

  const byCode = new Map<string, Text>();
  for (const [locale, text] of byPreference) {
    const code = codeOf(locale);
    if (code !== undefined && !byCode.has(code)) byCode.set(code, text);
  }
  return byCode;
}

/** OneSignal's code for a locale: the longest part of it that OneSignal knows. */
function codeOf(locale: string): string | undefined {
  const parts = locale.toLowerCase().split(/[-_]/u);
  const [language = ""] = parts;
  const longer = parts.slice(1).map((part) => BY_LOCALE.get(`${language}-${part}`));
  return longer.find((code) => code !== undefined) ?? BY_LOCALE.get(language);
}

/**
 * Keeps OneSignal from reading `{{ … }}` and `{% … %}` in a text as its template language, for the
 * text can hold what a user wrote: https://documentation.onesignal.com/docs/en/using-liquid-syntax
 */
function literal(text: string): string {
  if (!/\{[{%]/u.test(text)) return text;
  const closed = text.replace(/\{%(?=-?\s*endraw)/gu, "{ %");
  return `{% raw %}${closed}{% endraw %}`;
}
