/** Why `addToGroup` and `removeFromGroup` refuse a change. */
import { defineError } from "../../functions/define-error.js";
import { s } from "../../schema/index.js";

export const groupNotAccepted = defineError({
  id: "groupNotAccepted",
  data: s.object({ problem: s.string() }),
  message: ({ problem }) =>
    `RELKIT_NOTIFICATION_GROUP: Nothing was stored: ${problem}.\n  docs: https://relkit.dev/docs/errors/relkit-notification-group`,
  http: { status: 422 },
});
