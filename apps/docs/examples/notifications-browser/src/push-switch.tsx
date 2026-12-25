"use client";

/** Turns pushes to this browser on and off. */
import { api } from "@relkit/client";
import { usePush } from "@relkit/client/react";
import { pushClient } from "./push.js";

/** Asks for permission in a click, never when the page loads.
 * @returns The switch, or why there is none. */
export function PushSwitch() {
  // #region switch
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
  // #endregion switch
}
