const push = usePush(api.notifications, pushClient);

if (push.permission === "unsupported") return <p>This browser cannot get pushes.</p>;
if (push.permission === "denied") return <p>Allow notifications in the browser's settings.</p>;
return (
  <>
    <button onClick={() => void (push.enabled ? push.disable() : push.enable())}>
      {push.enabled ? "Turn pushes off" : "Turn pushes on"}
    </button>
    {push.error && <p role="alert">{push.error.message}</p>}
  </>
);
