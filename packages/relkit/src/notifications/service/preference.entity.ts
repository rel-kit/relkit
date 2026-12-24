/** A user's choice for one channel of one notification. Without a row the notification decides. */
import { defineEntity } from "../../database/define-entity.js";
import { exactString } from "../../database/fields.js";

export const Preference = defineEntity(
  "Preference",
  (t) => ({
    id: t.id("uuid"),
    userId: exactString(),
    notification: exactString(),
    channel: t.enum(["inbox", "push"]),
    enabled: t.boolean(),
  }),
  { table: "preferences", uniques: [["userId", "notification", "channel"]] },
);
