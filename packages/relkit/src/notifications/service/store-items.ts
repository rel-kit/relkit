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

/** A user a send stores a row for. */
export interface ItemRecipient {
  readonly userId: string;
  /** Whether the inbox lists it. */
  readonly inbox: boolean;
  /** The text, in the user's language. */
  readonly content: RenderedNotification;
}

/** What a send stores. */
export interface NewItems {
  readonly notification: string;
  readonly recipients: readonly ItemRecipient[];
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
  const { notification, recipients, idempotencyKey, now } = items;
  if (idempotencyKey === undefined) {
    const rows = recipients.map((recipient) => ({ ...recipient, id: uuidv7() }));
    await database.items.insertMany({
      data: rows.map(({ id, userId, inbox, content }) => ({
        id,
        userId,
        inbox,
        ...textOf(content),
        notification,
        createdAt: now,
      })),
    });
    return rows.map(({ id, userId, inbox }) => ({ id, userId, inbox, duplicate: false }));
  }

  const stored = new Map<string, StoredItem>();
  // In one order for every send, so that two with the same users never wait for each other.
  for (const { userId, inbox, content } of [...recipients].sort(byUser)) {
    const key = { notification, userId, idempotencyKey };
    const row = await database.items.upsert({
      where: key,
      create: { ...key, ...textOf(content), inbox, createdAt: now },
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

function textOf(content: RenderedNotification) {
  return {
    title: content.title,
    body: content.body ?? null,
    url: content.url ?? null,
    imageUrl: content.imageUrl ?? null,
    data: content.data ?? null,
  };
}

function byUser(left: { readonly userId: string }, right: { readonly userId: string }): number {
  if (left.userId === right.userId) return 0;
  return left.userId < right.userId ? -1 : 1;
}
