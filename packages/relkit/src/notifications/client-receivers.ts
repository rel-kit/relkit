/**
 * Who a `send` reaches (design D6, D22 and D23): users for a notification, and an audience for a
 * broadcast. What is refused names the count or the kind, and never an ID.
 */
import type { JsonValue } from "../contracts/index.js";
import type { NotificationDescriptorAny } from "./define-notification.types.js";
import { groupNameProblem } from "./group-name.js";
import {
  isTooLong,
  MAX_RECIPIENTS,
  NotificationGroupError,
  NotificationRecipientsError,
  NotificationTooLongError,
} from "./runtime-errors.js";
import type { SentAudience } from "./service/accept-input.js";

/** Users, each once, or the audience of a broadcast, which has none. */
export interface SendReceivers {
  readonly users: string[];
  readonly audience?: SentAudience;
}

/**
 * Reads `to` of a send.
 * @param name - The notification's name, for a refusal.
 * @param notification - The notification.
 * @param to - What the handler gave.
 * @returns The receivers.
 * @throws NotificationRecipientsError for users of a broadcast, an audience of another
 *   notification, no user or too many; NotificationTooLongError; NotificationGroupError.
 */
export function receiversOf(
  name: string,
  { broadcast }: NotificationDescriptorAny,
  to: unknown,
): SendReceivers {
  return broadcast ? { users: [], audience: audienceOf(name, to) } : { users: usersOf(name, to) };
}

/** Each user once. One without an ID is refused: a broadcast is stored under none. */
function usersOf(name: string, to: unknown): string[] {
  const refuse = (found: string) => new NotificationRecipientsError(name, found);
  if (audienceKeyOf(to) !== undefined) throw refuse("an audience, and it is not a broadcast");
  const listed: readonly unknown[] = Array.isArray(to) ? to : [to];
  if (listed.length === 0 || listed.length > MAX_RECIPIENTS) throw refuse(`${listed.length} users`);
  if (!listed.every((user): user is string => typeof user === "string" && user !== ""))
    throw refuse("a user without an ID");
  if (listed.some(isTooLong)) throw new NotificationTooLongError(name, "to");
  return [...new Set(listed)];
}

function audienceOf(name: string, to: unknown): SentAudience {
  const key = audienceKeyOf(to);
  if (key === undefined)
    throw new NotificationRecipientsError(name, "a user, and it is a broadcast", "audience");
  const value: unknown = Reflect.get(to as object, key);
  if (key === "provider") return { provider: storableAudience(name, value) };
  const problem = groupNameProblem(value);
  if (problem !== undefined) throw new NotificationGroupError(name, problem);
  return { group: value as string };
}

/** The provider's own audience as the database gives it back, so that what is stored is what is sent. */
function storableAudience(name: string, value: unknown): JsonValue {
  try {
    return JSON.parse(JSON.stringify(value)) as JsonValue;
  } catch {
    throw new NotificationRecipientsError(name, "an audience that JSON cannot hold", "audience");
  }
}

/** The one field of an audience; undefined for anything else. */
function audienceKeyOf(to: unknown): "group" | "provider" | undefined {
  if (to === null || typeof to !== "object" || Array.isArray(to)) return undefined;
  const [key, ...others] = Object.keys(to);
  if (others.length > 0 || Reflect.get(to, key ?? "") === undefined) return undefined;
  return key === "group" || key === "provider" ? key : undefined;
}
