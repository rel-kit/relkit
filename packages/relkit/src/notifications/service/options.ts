/**
 * The options of `defineNotificationsService` with their defaults. All but `userId` and `database`
 * are the props of the built-in export, so its functions read them from `context.props`.
 */
import type { AccessSession } from "../../contracts/access.types.js";
import { isDurationInput, type DurationInput } from "../../jobs/duration.js";
import { s } from "../../schema/index.js";

const duration = (fallback: DurationInput) =>
  s
    .string()
    .refine(
      (value) => isDurationInput(value) && Number.parseFloat(value) > 0,
      'Expected a duration, such as "90 days"',
    )
    .default(fallback);

const locale = () => s.string().min(1);

/** The props of the built-in export: each option that is data, with its default. */
export const notificationsProps = s
  .object({
    inbox: s
      .object({ live: s.boolean().default(true), retention: duration("90 days") })
      .default({}),
    devices: s.object({ staleAfter: duration("270 days") }).default({}),
    defaultLocale: locale().default("en"),
    locales: s.array(locale()).optional(),
  })
  .refine(
    ({ defaultLocale, locales }) => locales === undefined || locales.includes(defaultLocale),
    "Expected locales to include defaultLocale",
  )
  .transform((options) => ({ ...options, locales: options.locales ?? [options.defaultLocale] }));

/** The options as the service's functions read them. */
export interface NotificationsProps {
  /** The inbox: whether it has a live channel, and how long a row is listed. */
  readonly inbox: { readonly live: boolean; readonly retention: DurationInput };
  /** Devices: how long one is kept without being seen. */
  readonly devices: { readonly staleAfter: DurationInput };
  /** The language of a send that names none. */
  readonly defaultLocale: string;
  /** The languages the application writes, `defaultLocale` among them. */
  readonly locales: readonly string[];
}

/** What the service keeps beside its props, since a prop is data. */
export interface NotificationsSettings {
  /** Reads the user's ID from the session; `session.user.id` without it. */
  readonly userId?: ((session: AccessSession) => string) | undefined;
}
