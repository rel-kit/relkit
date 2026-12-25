/** Moves a driver to another depot, and with it to the depot's group. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region group
export const moveDriver = defineFunction({
  input: z.object({ driverId: z.string(), from: z.string(), to: z.string() }),
  output: z.object({}),
  dependencies: {
    functions: ["notifications.addToGroup", "notifications.removeFromGroup"],
  },
  handler: async ({ driverId, from, to }, context) => {
    const { addToGroup, removeFromGroup } = context.functions.notifications;
    await removeFromGroup({ group: `depot-${from}`, users: driverId });
    await addToGroup({ group: `depot-${to}`, users: driverId });
    return {};
  },
});
// #endregion group
