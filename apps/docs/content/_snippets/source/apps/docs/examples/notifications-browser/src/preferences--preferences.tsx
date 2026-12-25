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
