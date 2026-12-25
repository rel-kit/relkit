"use client";

import { useState } from "react";
import { changedCounts, type InboxChange } from "./notifications-changes.js";
import type { InboxItem, InboxSummary } from "./notifications.types.js";

type Counts = Pick<InboxSummary, "unseen" | "unread">;

/** What the server last returned for one inbox. */
interface InboxRead {
  readonly inbox: string | undefined;
  readonly counts: Counts;
  readonly items: readonly InboxItem[];
}

/**
 * Counts what is unseen and unread after the user's own marks. The counts and the rows are two reads,
 * and the first to arrive may hold a mark the other does not. So while a mark is on its way the two
 * are taken over together.
 * @param read - The inbox as the server last returned it.
 * @param changes - The user's unconfirmed marks.
 * @param isReading - Whether the counts or the rows are being read again.
 * @returns The counts to show.
 */
export function useInboxCounts(
  read: InboxRead,
  changes: readonly InboxChange[],
  isReading: boolean,
): Counts {
  const [together, setTogether] = useState(read);
  const isOwn = together.inbox === read.inbox;
  if (isOwn && changes.length > 0 && isReading)
    return changedCounts(together.counts, together.items, changes);
  if (!isOwn || together.counts !== read.counts || together.items !== read.items) setTogether(read);
  return changedCounts(read.counts, read.items, changes);
}
