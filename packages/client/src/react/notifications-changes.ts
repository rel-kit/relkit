/** Applies marks the server has not confirmed yet to the rows and the counts. */
import type { InboxItem, InboxSummary, UseNotificationsOptions } from "./notifications.types.js";

/** One mark of the user. Without `ids` it holds for every row in the inbox. */
export interface InboxChange {
  readonly kind: "seen" | "read" | "archive";
  readonly ids?: readonly string[];
  /** When the user made it. */
  readonly at: string;
}

type Counts = Pick<InboxSummary, "unseen" | "unread">;

/** The server counts no further. */
const CAP = 100;

const isListed = (item: InboxItem): boolean => item.archivedAt === null;
const isUnseen = (item: InboxItem): boolean => isListed(item) && item.seenAt === null;
const isUnread = (item: InboxItem): boolean => isListed(item) && item.readAt === null;

const filters: Readonly<
  Record<NonNullable<UseNotificationsOptions["filter"]>, (item: InboxItem) => boolean>
> = {
  all: isListed,
  unread: isUnread,
  archived: (item) => !isListed(item),
};

/**
 * Shows rows as they are after the changes, without those the filter no longer lists.
 * @param items - Rows as the server last returned them.
 * @param changes - The user's unconfirmed marks.
 * @param filter - The rows the caller lists.
 * @returns The rows to show.
 */
export function shownItems(
  items: readonly InboxItem[],
  changes: readonly InboxChange[],
  filter: NonNullable<UseNotificationsOptions["filter"]>,
): readonly InboxItem[] {
  return items.map((item) => changedItem(item, changes)).filter(filters[filter]);
}

/**
 * Applies changes to one row.
 * @param item - The row as the server returned it.
 * @param changes - Marks, in any order: none undoes another.
 * @returns The changed row, or the same object when no change concerns it.
 */
export function changedItem(item: InboxItem, changes: readonly InboxChange[]): InboxItem {
  return changes.filter((change) => concerns(change, item)).reduce(marked, item);
}

/**
 * Lowers the counts by the rows the changes took out of them.
 * @param counts - Counts as the server returned them.
 * @param items - Known rows, without the changes.
 * @param changes - The marks to count.
 * @returns The counts to show. A capped count stays, for nobody knows what is above it.
 */
export function changedCounts(
  counts: Counts,
  items: readonly InboxItem[],
  changes: readonly InboxChange[],
): Counts {
  const left = (count: number, open: (item: InboxItem) => boolean): number => {
    if (count >= CAP) return count;
    const closed = items.filter((item) => open(item) && !open(changedItem(item, changes)));
    return Math.max(0, count - closed.length);
  };
  const everyRow = changes.filter(({ ids }) => ids === undefined);
  return {
    unseen: everyRow.length > 0 ? 0 : left(counts.unseen, isUnseen),
    unread: everyRow.some(({ kind }) => kind === "read") ? 0 : left(counts.unread, isUnread),
  };
}

function concerns({ ids }: InboxChange, item: InboxItem): boolean {
  return ids === undefined ? isListed(item) : ids.includes(item.id);
}

function marked(item: InboxItem, { kind, at }: InboxChange): InboxItem {
  const seen = { ...item, seenAt: item.seenAt ?? at };
  switch (kind) {
    case "seen":
      return seen;
    case "read":
      return { ...seen, readAt: item.readAt ?? at };
    case "archive":
      return { ...seen, archivedAt: item.archivedAt ?? at };
  }
}
