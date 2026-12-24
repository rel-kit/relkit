/** Adds users to a group that broadcasts are sent to. For handlers: the users are its input. */
import { s } from "../../schema/index.js";
import { usesDatabase } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { changeGroup, groupInput, groupRefusals } from "./group-change.js";
import { addMembers } from "./memberships.js";

export const addToGroup = defineServiceFunction({
  description: "Adds users to a group, at the push provider too. For handlers alone.",
  input: groupInput,
  output: s.object({}),
  errors: groupRefusals as [],
  dependencies: usesDatabase,
  handler: async (change, context) => {
    await changeGroup(context, "join", change, addMembers);
    return {};
  },
});
