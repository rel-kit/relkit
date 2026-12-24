/**
 * The rows of a send, one for each user. A key is unique per notification and user, and two sends
 * may use one at the same time, so the database decides which of them was first.
 */
import { uuidv7 } from "../../database/held-sends.js";
import type { RenderedNotification } from "../client-content.js";
import type { ServiceTables } from "./context.js";

/** One user's row. */
export interface StoredItem {
  readonly id: string;
  readonly userId: string;
  /** Whether the inbox lists it. */
  readonly inbox: boolean;
  /** Whether an earlier send with the same key stored it. */
  readonly duplicate: boolean;
}

/** What a send stores. */
export interface NewItems {
  readonly notification: string;
  readonly recipients: readonly { readonly userId: string; readonly inbox: boolean }[];
  readonly content: RenderedNotification;
  readonly idempotencyKey: string | undefined;
  readonly now: Date;
}

/**
 * Stores one row for each user, or finds the one an earlier send with the same key stored.
 * @param database - The service's tables, in a transaction.
 * @param items - What is sent, and to whom.
 * @returns The rows, in the order of the users.
 */
export async function storeItems(
  database: ServiceTables,
  items: NewItems,
): Promise<readonly StoredItem[]> {
  const { notification, recipients, content, idempotencyKey, now } = items;
  const text = {
    title: content.title,
    body: content.body ?? null,
    url: content.url ?? null,
    imageUrl: content.imageUrl ?? null,
    data: content.data ?? null,
    createdAt: now,
  };
  if (idempotencyKey === undefined) {
    const rows = recipients.map((recipient) => ({ ...recipient, id: uuidv7() }));
    await database.items.insertMany({
      data: rows.map((row) => ({ ...row, ...text, notification })),
    });
    return rows.map((row) => ({ ...row, duplicate: false }));
  }

  const stored = new Map<string, StoredItem>();
  // In one order for every send, so that two with the same users never wait for each other.
  for (const { userId, inbox } of [...recipients].sort(byUser)) {
    const key = { notification, userId, idempotencyKey };
    const row = await database.items.upsert({
      where: key,
      create: { ...key, ...text, inbox },
      update: { repeatedAt: now },
    });
    stored.set(userId, {
      id: row.id,
      userId,
      inbox: row.inbox,
      duplicate: row.repeatedAt !== null,
    });
  }
  return recipients.map(({ userId }) => stored.get(userId)!);
}

function byUser(left: { readonly userId: string }, right: { readonly userId: string }): number {
  if (left.userId === right.userId) return 0;
  return left.userId < right.userId ? -1 : 1;
}
