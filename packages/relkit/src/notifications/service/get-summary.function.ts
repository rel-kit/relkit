/** What a badge shows: how many notifications the user has not seen, and has not read. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import { channelOf, databaseOf, ownInboxOf, usesDatabase } from "./context.js";

/** A count stops here, which a badge shows as "99+". */
const CAP = 100;

const capped = () => s.number().int().min(0).max(CAP);

export const getSummary = defineServiceFunction({
  description: "Counts the signed-in user's unseen and unread notifications, each up to 100.",
  input: s.object({}),
  output: s.object({
    unseen: capped(),
    unread: capped(),
    userId: s.string(),
    channel: s.string().nullable(),
  }),
  dependencies: usesDatabase,
  handler: async (_input, context) => {
    const { items } = databaseOf(context);
    const listed = { ...(await ownInboxOf(context)), archivedAt: null };
    const unseen = await items.count({ where: { ...listed, seenAt: null } });
    const unread = await items.count({ where: { ...listed, readAt: null } });

    return {
      unseen: Math.min(unseen, CAP),
      unread: Math.min(unread, CAP),
      userId: listed.userId,
      channel: channelOf(context),
    };
  },
});
