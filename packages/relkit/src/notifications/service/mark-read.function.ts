/** Marks notifications of the user as read: those named, or all that the inbox lists. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import { changesInbox, databaseOf, ownInboxOf } from "./context.js";
import { changedCount, itemIds } from "./item-ids.js";
import { sendUpdated } from "./live-inbox.js";

export const markRead = defineServiceFunction({
  description: "Marks the signed-in user's notifications as read, by ID or all of them.",
  // One object, not a union: a route file that names the function maps the body by its fields.
  input: s
    .object({ ids: itemIds.optional(), all: s.literal(true).optional() })
    .refine(({ ids, all }) => (ids === undefined) !== (all === undefined), "Expected ids or all"),
  output: changedCount,
  dependencies: changesInbox,
  handler: async ({ ids }, context) => {
    const { items } = databaseOf(context);
    const named = ids === undefined ? { archivedAt: null } : { id: { $in: ids } };
    const where = { ...(await ownInboxOf(context)), ...named };
    const now = context.time.now();

    await items.updateMany({ where: { ...where, seenAt: null }, data: { seenAt: now } });
    const changed = await items.updateMany({
      where: { ...where, readAt: null },
      data: { readAt: now },
    });
    await sendUpdated(context, where.userId, changed);
    return { changed };
  },
});
