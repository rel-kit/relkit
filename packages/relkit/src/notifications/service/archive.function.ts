/** Takes notifications of the user out of the inbox. They stay under the filter `archived`. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import { changesInbox, databaseOf, ownInboxOf } from "./context.js";
import { changedCount, itemIds } from "./item-ids.js";
import { sendUpdated } from "./live-inbox.js";

export const archive = defineServiceFunction({
  description: "Archives the signed-in user's notifications by ID.",
  input: s.object({ ids: itemIds }),
  output: changedCount,
  dependencies: changesInbox,
  handler: async ({ ids }, context) => {
    const { items } = databaseOf(context);
    const where = { ...(await ownInboxOf(context)), id: { $in: ids }, archivedAt: null };
    const now = context.time.now();

    await items.updateMany({ where: { ...where, seenAt: null }, data: { seenAt: now } });
    const changed = await items.updateMany({ where, data: { archivedAt: now } });
    await sendUpdated(context, where.userId, changed);
    return { changed };
  },
});
