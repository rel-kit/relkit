/**
 * Stores a send for each user it names (design D6). Only the client a handler sends with calls it:
 * it takes the users from its input, so the service does not list it, and no route may reach it.
 */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import type { NotificationReceipt } from "../client.types.js";
import { acceptInput } from "./accept-input.js";
import { notificationNamed, reachesUser } from "./choices.js";
import { changesInbox, databaseOf } from "./context.js";
import { sendCreated } from "./live-inbox.js";
import { storeItems, type StoredItem } from "./store-items.js";

export const accept = defineServiceFunction({
  description: "Stores a notification for each of its users.",
  input: acceptInput,
  output: s.array(
    s.object({
      id: s.string(),
      duplicate: s.boolean(),
      channels: s.object({
        inbox: s.union([s.literal("stored"), s.literal("off")]),
        push: s.union([s.literal("queued"), s.literal("off"), s.literal("noDevice")]),
      }),
    }),
  ),
  dependencies: changesInbox,
  handler: async ({ notification: name, users, content, idempotencyKey }, context) => {
    const notification = notificationNamed(name);
    const items = await databaseOf(context).transaction(async (database) => {
      const choices = await database.preferences.findMany({
        where: { notification: name, userId: { $in: users } },
      });
      const stored = await storeItems(database, {
        notification: name,
        recipients: users.map((userId) => ({
          userId,
          inbox: reachesUser(notification, "inbox", userId, choices),
        })),
        content,
        idempotencyKey,
        now: context.time.now(),
      });
      return stored.map((item) => ({
        ...item,
        push: reachesUser(notification, "push", item.userId, choices),
      }));
    });
    await sendCreated(
      context,
      items
        .filter((item) => item.inbox && !item.duplicate)
        .map(({ id, userId }) => ({
          userId,
          event: {
            id,
            notification: name,
            title: content.title,
            body: content.body ?? null,
            url: content.url ?? null,
          },
        })),
    );
    return items.map(receiptOf);
  },
});

function receiptOf(item: StoredItem & { readonly push: boolean }): NotificationReceipt {
  return {
    id: item.id,
    duplicate: item.duplicate,
    channels: { inbox: item.inbox ? "stored" : "off", push: item.push ? "noDevice" : "off" },
  };
}
