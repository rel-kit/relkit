/**
 * What a user may choose (design D5): one switch for each channel a notification uses. Its
 * `preference` says where a switch stands without a choice, and whether it can move.
 */
import { descriptorsNamed, descriptorsOfKind } from "../../invocation/descriptor-names.js";
import type {
  NotificationChannel,
  NotificationDescriptorAny,
} from "../define-notification.types.js";

/** The channels, in the order a settings screen shows them. */
export const CHANNELS: readonly NotificationChannel[] = ["inbox", "push"];

/**
 * The application's notifications a user can have a choice about: all but the broadcasts, which go
 * to an audience the provider holds.
 * @returns Each name with its descriptor, by name.
 */
export function chosenNotifications(): readonly (readonly [string, NotificationDescriptorAny])[] {
  return (
    descriptorsOfKind("notification") as readonly (readonly [string, NotificationDescriptorAny])[]
  ).filter(([, notification]) => !notification.broadcast);
}

/**
 * A notification of the application.
 * @param name - Its name, `<service>.<word>`.
 * @returns The descriptor.
 * @throws TypeError when the application has none of that name.
 */
export function notificationNamed(name: string): NotificationDescriptorAny {
  const [found] = descriptorsNamed("notification", name);
  if (found === undefined) throw new TypeError(`The application has no notification ${name}.`);
  return found[1] as NotificationDescriptorAny;
}

/**
 * Whether a notification uses a channel at all.
 * @param notification - The notification.
 * @param channel - The channel.
 * @returns True when it has a switch for the channel.
 */
export function usesChannel(
  notification: NotificationDescriptorAny,
  channel: NotificationChannel,
): boolean {
  const { inbox, push } = notification.channels;
  return channel === "inbox" ? inbox : push !== undefined;
}

/** A choice a user made, as the preferences entity stores it. */
interface StoredChoice {
  readonly userId: string;
  readonly channel: string;
  readonly enabled: boolean;
}

/**
 * Whether a notification reaches a user on a channel.
 * @param notification - The notification.
 * @param channel - The channel.
 * @param userId - The user.
 * @param choices - The stored choices about this notification, of any users.
 * @returns True when the notification uses the channel and it is on for the user.
 */
export function reachesUser(
  notification: NotificationDescriptorAny,
  channel: NotificationChannel,
  userId: string,
  choices: readonly StoredChoice[],
): boolean {
  if (!usesChannel(notification, channel)) return false;
  const choice = choices.find((stored) => stored.userId === userId && stored.channel === channel);
  return isChannelOn(notification, channel, choice?.enabled);
}

/**
 * Whether a channel is on for a user.
 * @param notification - The notification.
 * @param channel - A channel it uses.
 * @param choice - What the user chose; undefined without a choice.
 * @returns The state: a `required` one is always on, and an `optIn` push is off until it is chosen.
 */
export function isChannelOn(
  notification: NotificationDescriptorAny,
  channel: NotificationChannel,
  choice: boolean | undefined,
): boolean {
  if (notification.preference === "required") return true;
  return choice ?? !(notification.preference === "optIn" && channel === "push");
}
