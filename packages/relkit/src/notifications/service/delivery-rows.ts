/** Writes the rows of `deliveries`, whichever kind of call they are. */
import type { ServiceTables } from "./context.js";

/** Rows per statement, which keeps its parameters under the limit of every database. */
const ROWS_PER_INSERT = 500;

/** The states of a delivery that has not ended. */
export const UNFINISHED = ["pending", "sending"] as const;

type NewDeliveries = Parameters<ServiceTables["deliveries"]["insertMany"]>[0]["data"];

/**
 * Stores deliveries in as few statements as the databases allow.
 * @param database - The service's tables.
 * @param rows - The rows.
 */
export async function insertDeliveries(
  database: Pick<ServiceTables, "deliveries">,
  rows: NewDeliveries,
): Promise<void> {
  for (let start = 0; start < rows.length; start += ROWS_PER_INSERT)
    await database.deliveries.insertMany({ data: rows.slice(start, start + ROWS_PER_INSERT) });
}

/**
 * When a delivery that is due now is due in the table. A column of MySQL holds whole seconds and
 * rounds to the nearest, which would put it up to half a second ahead, where the worker that is woken
 * for it does not see it.
 * @param time - The time, in milliseconds.
 * @returns The start of its second.
 */
export const startOfSecond = (time: number): number => Math.floor(time / 1_000) * 1_000;
