/**
 * The row type of `findNearest`. The database's own result field is kept: `distance` (lower is
 * closer) on Postgres, `score` (higher is closer) on MongoDB. An entity whose key is
 * `t.id("objectId")` opens only on a `mongo()` entry, so its key type says which.
 */
import type { FieldsOf, Row } from "./entity.types.js";

/** Whether an entity is a MongoDB entity: its primary key is `t.id("objectId")`. */
type IsDocumentEntity<E> = {
  [K in keyof FieldsOf<E>]: NonNullable<
    (FieldsOf<E>[K] & { readonly "~field"?: { readonly flags: object } })["~field"]
  >["flags"] extends { readonly objectId: true }
    ? K
    : never;
}[keyof FieldsOf<E>] extends never
  ? false
  : true;

/**
 * A row of `findNearest`: with `score` (higher is closer) on MongoDB, `distance` (lower is closer)
 * on Postgres.
 */
export type NearestRow<E> =
  IsDocumentEntity<E> extends true
    ? Row<E> & { readonly score: number }
    : Row<E> & { readonly distance: number };
