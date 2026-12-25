"use client";

/** The user's settings: one checkbox for each channel a notification uses. */
import { api } from "@relkit/client";
import { useNotificationPreferences } from "@relkit/client/react";

const channels = ["inbox", "push"] as const;

/** Lets the user turn a notification off and on.
 * @returns The application's notifications with a checkbox for each channel. */
export function Preferences() {
  // #region preferences
  const { notifications, set, error } = useNotificationPreferences(api.notifications);

  return (
    <form>
      {error && <p role="alert">{error.message}</p>}
      {notifications.map((item) =>
        channels.map((channel) => {
          const choice = item.channels[channel];
          if (choice === undefined) return null;
          return (
            <label key={`${item.notification}:${channel}`}>
              <input
                type="checkbox"
                checked={choice.enabled}
                disabled={!choice.changeable}
                onChange={() => void set(item.notification, channel, !choice.enabled)}
              />
              {item.title ?? item.notification}, {channel}
            </label>
          );
        }),
      )}
    </form>
  );
  // #endregion preferences
}
