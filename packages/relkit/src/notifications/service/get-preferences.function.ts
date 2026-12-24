/** What the user can choose: every notification of the application, with the state of its channels. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import { CHANNELS, chosenNotifications, isChannelOn, usesChannel } from "./choices.js";
import { currentUserOf, databaseOf, usesDatabase } from "./context.js";

const channelState = s.object({ enabled: s.boolean(), changeable: s.boolean() });

export const getPreferences = defineServiceFunction({
  description: "Lists the application's notifications with the signed-in user's choices.",
  input: s.object({}),
  output: s.object({
    notifications: s.array(
      s.object({
        notification: s.string(),
        title: s.string().optional(),
        description: s.string().optional(),
        channels: s.object({ inbox: channelState.optional(), push: channelState.optional() }),
      }),
    ),
  }),
  dependencies: usesDatabase,
  handler: async (_input, context) => {
    const userId = await currentUserOf(context);
    const rows = await databaseOf(context).preferences.findMany({ where: { userId } });
    const choices = new Map<string, boolean>(
      rows.map((row) => [`${row.notification} ${row.channel}`, row.enabled]),
    );
    return {
      notifications: chosenNotifications().map(([name, notification]) =>
        entryOf(name, notification, (channel) => choices.get(`${name} ${channel}`)),
      ),
    };
  },
});

/** One notification as a settings screen shows it, with only the channels it uses. */
function entryOf(
  name: string,
  notification: NotificationDescriptorAny,
  choiceOf: (channel: string) => boolean | undefined,
) {
  const { title, description, preference } = notification;
  return {
    notification: name,
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    channels: Object.fromEntries(
      CHANNELS.filter((channel) => usesChannel(notification, channel)).map((channel) => [
        channel,
        {
          enabled: isChannelOn(notification, channel, choiceOf(channel)),
          changeable: preference !== "required",
        },
      ]),
    ),
  };
}
