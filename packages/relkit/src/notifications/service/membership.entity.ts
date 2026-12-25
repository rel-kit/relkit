/** A user in a group that notifications are sent to. */
import { defineEntity } from "../../database/define-entity.js";
import { exactString } from "../../database/fields.js";

export const Membership = defineEntity(
  "Membership",
  (t) => ({
    id: t.id("uuid"),
    userId: exactString(),
    // `group` is a reserved word in all three databases.
    group: exactString({ length: 100 }).column("group_name").index(),
    createdAt: t.datetime(),
  }),
  { table: "memberships", uniques: [["userId", "group"]] },
);
