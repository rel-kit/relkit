/** The language a notification is written in for one user or one device (design D6). */
import type { NotificationsProps } from "./options.js";

/**
 * The language of `locales` that suits a device: the device's own, else the same language of any
 * region, else `defaultLocale`. A device names its language itself, so only one that the
 * application writes reaches `content`.
 * @param device - The device's language, such as `ar-EG`; null when it gave none.
 * @param props - The options of the mount.
 * @returns One of `locales`.
 */
export function writtenLocale(
  device: string | null | undefined,
  { locales, defaultLocale }: Pick<NotificationsProps, "locales" | "defaultLocale">,
): string {
  if (device === null || device === undefined) return defaultLocale;
  const wanted = device.toLowerCase();
  return (
    locales.find((locale) => locale.toLowerCase() === wanted) ??
    locales.find((locale) => languageOf(locale) === languageOf(wanted)) ??
    defaultLocale
  );
}

function languageOf(locale: string): string {
  return locale.toLowerCase().split("-")[0]!;
}
