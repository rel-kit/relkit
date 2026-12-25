/** The signed-in user's notifications, newest first, a page at a time. */
import { defineServiceFunction } from "./define-service-function.js";
import { s } from "../../schema/index.js";
import type { Row } from "../../database/entity.types.js";
import { databaseOf, ownInboxOf, usesDatabase } from "./context.js";
import { afterCursor, cursorOf, cursorSchema } from "./cursor.js";
import { textRecord } from "./text-record.js";
import type { Item } from "./item.entity.js";

/** What each filter adds to the user's inbox. */
const FILTERS = {
  all: { archivedAt: null },
  unread: { archivedAt: null, readAt: null },
  archived: { archivedAt: { $ne: null } },
};

const time = () => s.string().datetime();

const inboxItem = s.object({
  id: s.string(),
  notification: s.string(),
  title: s.string(),
  body: s.string().nullable(),
  url: s.string().nullable(),
  imageUrl: s.string().nullable(),
  data: textRecord.nullable(),
  createdAt: time(),
  seenAt: time().nullable(),
  readAt: time().nullable(),
  archivedAt: time().nullable(),
});

export const listInbox = defineServiceFunction({
  description: "Lists the signed-in user's notifications, newest first.",
  input: s.object({
    filter: s.union([s.literal("all"), s.literal("unread"), s.literal("archived")]).default("all"),
    cursor: cursorSchema.optional(),
    limit: s.number().int().min(1).max(100).default(20),
  }),
  output: s.object({ items: s.array(inboxItem), nextCursor: s.string().nullable() }),
  dependencies: usesDatabase,
  handler: async ({ filter, cursor, limit }, context) => {
    const rows = await databaseOf(context).items.findMany({
      where: {
        $and: [await ownInboxOf(context), FILTERS[filter], afterCursor(cursor)],
      },
      orderBy: { createdAt: "desc", id: "desc" },
      // One more than the page, which says whether another page follows.
      limit: limit + 1,
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      items: page.map(shownItem),
      nextCursor: rows.length > limit && last !== undefined ? cursorOf(last) : null,
    };
  },
});

/** A notification as its user gets it. */
export type ShownItem = ReturnType<typeof shownItem>;

/**
 * A row as the caller gets it: without its user and key, and with its times as text.
 * @param row - The row.
 * @returns The item.
 */
export function shownItem(row: Row<typeof Item>) {
  return {
    id: row.id,
    notification: row.notification,
    title: row.title,
    body: row.body,
    url: row.url,
    imageUrl: row.imageUrl,
    data: row.data as Readonly<Record<string, string>> | null,
    createdAt: row.createdAt.toISOString(),
    seenAt: row.seenAt?.toISOString() ?? null,
    readAt: row.readAt?.toISOString() ?? null,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}
