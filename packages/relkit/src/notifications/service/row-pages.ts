/** How the service and its worker read rows whose number has no small limit. */

/** The most rows one read returns. */
export const MAX_ROWS = 1_000;

/**
 * Reads every row, a page at a time.
 * @param read - Reads one page, in an order that stays the same.
 * @returns The rows.
 */
export async function everyRow<Row>(
  read: (page: { readonly limit: number; readonly offset: number }) => Promise<readonly Row[]>,
): Promise<readonly Row[]> {
  const rows: Row[] = [];
  for (;;) {
    const page = await read({ limit: MAX_ROWS, offset: rows.length });
    rows.push(...page);
    if (page.length < MAX_ROWS) return rows;
  }
}
