/**
 * The types of entity filters: a filter's params are read from its `where` callback, so
 * `database.withFilters` and a read's `filters` reject a filter name the entity does not declare
 * and params of another shape.
 */
import type { FiltersOf } from "./entity.types.js";
import type { Where } from "./repository.types.js";

/**
 * One named filter of an entity: a fixed `where`, or a callback that builds it from params, such as
 * the organization of a tenant filter. Annotate the callback's parameter; calls are checked
 * against it.
 * @typeParam E - The entity.
 * @experimental Labs: filters can change in any release.
 */
export interface EntityFilter<E> {
  /** The rows the filter keeps. */
  readonly where: Where<E> | ((params: never) => Where<E>);
  /** Whether the filter is on until a call turns it off; false by default. */
  readonly enabled?: boolean;
}

/** The `filters` option of an entity: filters by name. */
export type EntityFilters<E> = Readonly<Record<string, EntityFilter<E>>>;

/** A filter as the run time reads it. */
export interface EntityFilterRuntime {
  readonly where: object | ((params: object) => object);
  readonly enabled: boolean;
}

/** The filters one call sets, as the run time reads them. */
export type FilterSettings = Readonly<Record<string, boolean | object>>;

/** The params of one filter: those of its `where` callback; none for a fixed `where`. */
type ParamsOf<F> = F extends { readonly where: (params: infer P) => unknown } ? P : never;

/** What a call may set for each declared filter. */
type Declared<Filters> = {
  readonly [K in keyof Filters]?: boolean | ParamsOf<Filters[K]>;
};

/** Rejects every name when no filter is declared: `{}` alone would accept any. */
type Strict<Params> = [keyof Params] extends [never] ? { readonly [name: string]: never } : Params;

/**
 * The filters one call turns on, off, or gives params: `false` turns a filter off, `true` turns it
 * on, and an object turns it on with the params of its `where` callback.
 * @typeParam E - The entity.
 * @experimental Labs: filters can change in any release.
 */
export type FilterParams<E> = Strict<Declared<FiltersOf<E>>>;

/** Turns a union into the intersection of its members. */
type Intersect<Union> = (Union extends unknown ? (value: Union) => void : never) extends (
  value: infer All,
) => void
  ? All
  : never;

/**
 * The filters `database.withFilters` takes: those of every entity of the service. A name two
 * entities share takes params that fit both.
 * @typeParam Entities - The service's entities.
 */
export type ServiceFilterParams<Entities> = Strict<
  Intersect<{ [K in keyof Entities]: Declared<FiltersOf<Entities[K]>> }[keyof Entities]>
>;
