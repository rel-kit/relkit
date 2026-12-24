/** Cursors of the inbox: the created time and ID of the last row, so a new row shifts no page. */
import { s } from "../../schema/index.js";

const CURSOR = /^(\d{1,15})\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/iu;

/** The row a page ended at. */
interface PageEnd {
  readonly createdAt: Date;
  readonly id: string;
}

/** MySQL keeps no time past the year 9999, and fails on a later one instead of matching nothing. */
const LATEST = Date.UTC(9999, 0);

/** The cursor as a caller passes it. */
export const cursorSchema = s
  .string()
  .refine(
    (value) => Number(CURSOR.exec(value)?.[1] ?? LATEST) < LATEST,
    "Expected a nextCursor of listInbox",
  );

/**
 * The cursor of a row.
 * @param row - The last row of a page.
 * @returns The text to pass as `cursor`.
 */
export function cursorOf(row: PageEnd): string {
  return `${row.createdAt.getTime()}.${row.id}`;
}

/**
 * The filter of the rows after a cursor, newest first.
 * @param cursor - Text that passed `cursorSchema`; none starts at the newest row.
 * @returns A `where` of `items`.
 */
export function afterCursor(cursor: string | undefined) {
  const [, time, id] = CURSOR.exec(cursor ?? "") ?? [];
  if (time === undefined || id === undefined) return {};
  const createdAt = new Date(Number(time));
  return { $or: [{ createdAt: { $lt: createdAt } }, { createdAt, id: { $lt: id } }] };
}
