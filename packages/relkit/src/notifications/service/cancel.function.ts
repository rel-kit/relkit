/**
 * Takes a notification back (design D26). Only the client a handler sends with calls it: it asks for
 * no user, so the service does not list it.
 */
import { s } from "../../schema/index.js";
import { mountSettingsOf } from "../../services/import-context.js";
import { wakePushWorker } from "../push-wake.js";
import { changesInbox, databaseOf } from "./context.js";
import { defineServiceFunction } from "./define-service-function.js";
import { sendUpdated } from "./live-inbox.js";
import { recallPushes } from "./recall-pushes.js";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
const counted = s.number().int().nonnegative();
const nothing = { inbox: "none", push: { stopped: 0, recalling: 0, sent: 0 } } as const;

export const cancel = defineServiceFunction({
  description: "Takes a notification back.",
  input: s.object({ notification: s.string(), id: s.string() }),
  output: s.object({
    id: s.string(),
    inbox: s.union([s.literal("removed"), s.literal("none")]),
    push: s.object({ stopped: counted, recalling: counted, sent: counted }),
  }),
  dependencies: changesInbox,
  handler: async ({ notification, id }, context) => {
    // Postgres fails on a malformed ID, where the other databases find nothing.
    if (!UUID.test(id)) return { id, ...nothing };
    const settings = mountSettingsOf(context);
    const taken = await databaseOf(context).transaction(async (database) => {
      const item = await database.items.findOne({ where: { id, notification } });
      if (item === null) return undefined;
      const removed = await database.items.deleteMany({ where: { id, notification } });
      if (removed === 0) return undefined;
      const push = await recallPushes(database, settings, id, context.time.now());
      return { item, push };
    });
    if (taken === undefined) return { id, ...nothing };

    const { item, push } = taken;
    if (push.recalling > 0) wakePushWorker(settings);
    if (item.inbox) await sendUpdated(context, item.userId, 1);
    return { id, inbox: item.inbox ? ("removed" as const) : ("none" as const), push };
  },
});
