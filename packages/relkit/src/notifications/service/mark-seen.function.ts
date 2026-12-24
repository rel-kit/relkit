/** Marks what the user has in the inbox as seen, as when the inbox opens. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import { changesInbox, databaseOf, ownInboxOf } from "./context.js";
import { changedCount } from "./item-ids.js";
import { sendUpdated } from "./live-inbox.js";

export const markSeen = defineServiceFunction({
  description: "Marks every notification the signed-in user has as seen.",
  input: s.object({}),
  output: changedCount,
  dependencies: changesInbox,
  handler: async (_input, context) => {
    const own = await ownInboxOf(context);
    const changed = await databaseOf(context).items.updateMany({
      where: { ...own, seenAt: null },
      data: { seenAt: context.time.now() },
    });
    await sendUpdated(context, own.userId, changed);
    return { changed };
  },
});
