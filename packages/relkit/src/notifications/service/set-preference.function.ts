/** Keeps the user's choice for one channel of one notification. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import { chosenNotifications, usesChannel } from "./choices.js";
import { currentUserOf, databaseOf, failOf, usesDatabase } from "./context.js";

/** Named for the registry of no application, so they are not typed as one's names. */
const refusals = ["notifications.preferenceUnknown", "notifications.preferenceRequired"];

const choice = s.object({
  notification: s.string(),
  channel: s.union([s.literal("inbox"), s.literal("push")]),
  enabled: s.boolean(),
});

export const setPreference = defineServiceFunction({
  description: "Turns one channel of one notification on or off for the signed-in user.",
  input: choice,
  output: choice,
  errors: refusals as [],
  dependencies: usesDatabase,
  handler: async ({ notification: name, channel, enabled }, context) => {
    const userId = await currentUserOf(context);
    const [, notification] = chosenNotifications().find(([known]) => known === name) ?? [];
    const refused = { notification: name, channel };
    if (notification === undefined || !usesChannel(notification, channel))
      return failOf(context)("notifications.preferenceUnknown", refused);
    if (notification.preference === "required")
      return failOf(context)("notifications.preferenceRequired", refused);

    const key = { userId, notification: name, channel };
    await databaseOf(context).preferences.upsert({
      where: key,
      create: { ...key, enabled },
      update: { enabled },
    });
    return { ...refused, enabled };
  },
});
