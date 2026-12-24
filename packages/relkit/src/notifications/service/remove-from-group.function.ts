/** Removes users from a group that broadcasts are sent to. For handlers: the users are its input. */
import { s } from "../../schema/index.js";
import { usesDatabase } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { changeGroup, groupInput, groupRefusals } from "./group-change.js";

export const removeFromGroup = defineServiceFunction({
  description: "Removes users from a group, at the push provider too. For handlers alone.",
  input: groupInput,
  output: s.object({}),
  errors: groupRefusals as [],
  dependencies: usesDatabase,
  handler: async (change, context) => {
    await changeGroup(context, "leave", change, (database, group, users) =>
      database.memberships.deleteMany({ where: { group, userId: { $in: users } } }),
    );
    return {};
  },
});
