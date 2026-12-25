/**
 * Resolves the `channels` of a notification: which are on, and how it is pushed. It keeps what the
 * author wrote, also where two options do not go together, so that `relkit check` can report it.
 */
import { normalizeId } from "../contracts/index.js";
import { isDurationInput, type DurationInput } from "../jobs/duration.js";
import type {
  NotificationPush,
  ResolvedNotificationChannels,
} from "./define-notification.types.js";
import { assertBoolean, assertChoice } from "./notification-options.js";

const CHANNELS: ReadonlySet<string> = new Set(["inbox", "push"]);
const PUSH_OPTIONS: ReadonlySet<string> = new Set([
  "connection",
  "after",
  "unless",
  "ttl",
  "collapseKey",
  "provider",
]);
const DEFAULT_TTL = "1 day";

/**
 * Applies the defaults of a notification's channels.
 * @param value - The authored `channels`.
 * @param broadcast - Whether the notification is a broadcast, which starts with push alone.
 * @returns The inbox as on or off, and the push when it is on.
 * @throws TypeError for an unknown channel or push option, or a malformed one.
 * @example resolveChannels({ push: true }, false); // { inbox: true, push: { ttl: "1 day" } }
 */
export function resolveChannels(
  value: unknown,
  broadcast: boolean,
): ResolvedNotificationChannels<never> {
  const channels = value === undefined ? {} : optionsOf("channels", value, CHANNELS);
  assertBoolean("channels.inbox", channels.inbox);
  const inbox = typeof channels.inbox === "boolean" ? channels.inbox : !broadcast;
  const push = channels.push ?? broadcast;

  if (push === false) return { inbox };
  return { inbox, push: push === true ? { ttl: DEFAULT_TTL } : resolvePush(push) };
}

/** Checks the push options and keeps `connection` as `profile`, as every descriptor does. */
function resolvePush(value: unknown): NotificationPush<never> {
  const push = optionsOf("channels.push", value, PUSH_OPTIONS);
  assertDuration("after", push.after);
  const ttl = push.ttl ?? DEFAULT_TTL;
  assertDuration("ttl", ttl);
  assertChoice("channels.push.unless", push.unless, ["seen", "read"]);
  if (push.collapseKey !== undefined && typeof push.collapseKey !== "function")
    throw new TypeError(
      "defineNotification channels.push.collapseKey must be a function of the input.",
    );
  if (push.provider !== undefined && typeof push.provider !== "function")
    optionsOf("channels.push.provider", push.provider);

  const { connection, ...options } = push;
  return {
    ...options,
    ttl,
    ...(connection === undefined ? {} : { profile: normalizeId(connection) }),
  } as NotificationPush<never>;
}

function assertDuration(name: string, value: unknown): asserts value is DurationInput | undefined {
  if (value !== undefined && !isDurationInput(value))
    throw new TypeError(
      `defineNotification channels.push.${name} must be a duration, such as "2 minutes".`,
    );
}

/** Reads an object of options and refuses a key that is not one of `accepted`, when given. */
function optionsOf(
  name: string,
  value: unknown,
  accepted?: ReadonlySet<string>,
): Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`defineNotification ${name} must be an object.`);
  for (const key of Object.keys(value))
    if (accepted !== undefined && !accepted.has(key))
      throw new TypeError(`"${key}" is not an option of defineNotification ${name}.`);
  return value as Readonly<Record<string, unknown>>;
}
