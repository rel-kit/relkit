/** What data or routing is keyed by a descriptor's stored ID, by kind (design D15, TJ-045). */
import type { RenameKind } from "./rename.types.js";

const KEYED_BY: Partial<Readonly<Record<RenameKind, string>>> = {
  task: "Runs, schedules and deduplication are keyed by the task's ID",
  job: "Schedules and runs are keyed by the job's ID",
  event: "The event functions on it and its stored deliveries are keyed by the event's ID",
  "event-function": "Its stored deliveries are keyed by the event function's ID",
  cache: "Cache entries are keyed by the cache's ID",
  bucket: "Stored objects are keyed by the bucket's ID",
  channel: "Its stored messages are keyed by the channel's ID",
  notification:
    "Inbox items, idempotency keys and the users' choices are keyed by the notification's ID",
  error: "Clients match the error's public code, which is its ID",
};

/**
 * What a rename of this kind moves away from the descriptor, if anything.
 * @param kind - The descriptor's kind.
 * @returns A sentence, or undefined for a kind nothing durable is keyed by.
 */
export const keyedBy = (kind: RenameKind): string | undefined => KEYED_BY[kind];
