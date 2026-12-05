/** The types of the statements `sql` builds for `database.query`. */

/** A value sent as a bound parameter. */
export type SqlParameter = string | number | bigint | boolean | Date | null | Uint8Array;

/**
 * A statement for `database.query`: its text with `?` placeholders and its parameters.
 * @typeParam Row - The row type it returns.
 */
export interface SqlStatement<Row = Record<string, SqlParameter>> {
  /** The text, with one `?` per parameter. */
  readonly text: string;
  /** The bound parameters, in order. */
  readonly parameters: readonly SqlParameter[];
  /** Type-level row; never present at run time. */
  readonly "~row"?: Row;
}
