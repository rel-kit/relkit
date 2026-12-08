/**
 * The types of an entity's lifecycle hooks: each hook's arguments are read from the entity, so a
 * hook that names a field the entity does not have fails to compile.
 */
import type { Insert, KeyWhere, Row, Update } from "./entity.types.js";

/** What a hook returns: nothing, now or later. */
type HookResult = void | Promise<void>;

/**
 * The lifecycle hooks of an entity's key writes. A `before` hook receives what the call passed and an
 * `after` hook the row it wrote, or `null` when no row matched. A hook observes and may throw; it
 * does not change the write.
 * @typeParam E - The entity.
 * @experimental Labs: entity hooks can change in any release.
 */
export interface EntityHooks<E> {
  readonly beforeInsert?: (args: { readonly data: Readonly<Insert<E>> }) => HookResult;
  readonly afterInsert?: (args: { readonly row: Readonly<Row<E>> }) => HookResult;
  readonly beforeUpdate?: (args: {
    readonly where: KeyWhere<E>;
    readonly data: Readonly<Update<E>>;
  }) => HookResult;
  readonly afterUpdate?: (args: { readonly row: Readonly<Row<E>> | null }) => HookResult;
  readonly beforeUpsert?: (args: {
    readonly where: KeyWhere<E>;
    readonly create: Readonly<Insert<E>>;
    readonly update: Readonly<Update<E>>;
  }) => HookResult;
  readonly afterUpsert?: (args: { readonly row: Readonly<Row<E>> }) => HookResult;
  readonly beforeDelete?: (args: { readonly where: KeyWhere<E> }) => HookResult;
  readonly afterDelete?: (args: { readonly row: Readonly<Row<E>> | null }) => HookResult;
}

/** The hooks as the run time calls them, by name. */
export type EntityHooksRuntime = Readonly<
  Record<string, ((args: object) => void | Promise<void>) | undefined>
>;
