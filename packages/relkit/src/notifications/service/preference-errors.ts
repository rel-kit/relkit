/** Why `setPreference` refuses a choice. */
import { defineError } from "../../functions/define-error.js";
import { s } from "../../schema/index.js";

const choice = s.object({ notification: s.string(), channel: s.string() });

export const preferenceUnknown = defineError({
  id: "preferenceUnknown",
  data: choice,
  message: ({ notification, channel }) =>
    `There is no notification ${notification} with the channel ${channel} to choose.`,
  http: { status: 404 },
});

export const preferenceRequired = defineError({
  id: "preferenceRequired",
  data: choice,
  message: ({ notification }) => `${notification} is required and cannot be turned off.`,
  http: { status: 409 },
});
