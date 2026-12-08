/**
 * The types of `defineView` (Labs): a view is an entity with a `view` kind, and its repository has
 * the read methods only, with `refresh` for a materialized view.
 * @experimental Labs: views can change in any release.
 */
import type { ViewKind } from "./define-entity.types.js";
import type { Entity } from "./entity.types.js";
import type { FieldMap } from "./fields.types.js";
import type { Repository } from "./repository.types.js";
import type { SqlStatement } from "./sql.types.js";

/**
 * A view: a read-only entity backed by a query.
 * @typeParam Name - The view name.
 * @typeParam Fields - The field map of its rows.
 * @typeParam Kind - How it is stored.
 * @experimental Labs: views can change in any release.
 */
export type View<
  Name extends string = string,
  Fields extends FieldMap = FieldMap,
  Kind extends ViewKind = ViewKind,
> = Entity<Name, Fields, readonly [], {}> & { readonly view: Kind };

/**
 * The options of `defineView`.
 * @typeParam Kind - How the view is stored.
 * @experimental Labs: views can change in any release.
 */
export interface ViewOptions<Kind extends ViewKind = ViewKind> {
  /** The query whose rows the view holds: `sql\`select …\``, without bound values. */
  readonly query: SqlStatement | string;
  /**
   * How the view is stored: `"virtual"`, the default, runs the query on each read; `"view"` is a
   * database view; `"materialized"` is a Postgres materialized view that `refresh` recomputes.
   */
  readonly kind?: Kind;
  /** The entities the query reads; the graph records an edge from the view to each. */
  readonly reads?: readonly object[];
  /** The view's name in the database; defaults to the snake-case plural of the view name. */
  readonly table?: string;
  /** How field names become column names, as on an entity. */
  readonly columns?: "preserve" | "snake_case";
}

/**
 * The repository of a view: reads only, and `refresh` on a materialized view.
 * @typeParam E - The view.
 * @experimental Labs: views can change in any release.
 */
export type ViewRepository<E> = Pick<
  Repository<E>,
  "findOne" | "findOneOrFail" | "findMany" | "count"
> &
  (E extends { readonly view: "materialized" }
    ? {
        /** Recomputes the materialized view's rows. */
        refresh(): Promise<void>;
      }
    : {});
