/**
 * The types of the entities of imported services (design D13 and D14, Labs). The generated context
 * registry fills `Relkit.ImportedEntities` with one entry per imported entity, under its prefixed
 * accessor, naming the entity and the database service the import is bound to. `Database<S>` adds
 * those of `S` as read-only repositories: the application reads an import's tables and never
 * writes them.
 */
import type { Repository } from "./repository.types.js";

/**
 * The repository of an imported entity, as the application sees it: reads only.
 * @typeParam E - The entity.
 * @experimental
 */
export type ImportedRepository<E> = Pick<
  Repository<E>,
  "findOne" | "findOneOrFail" | "findMany" | "count" | "findNearest"
>;

/**
 * The read-only repositories of the imported entities bound to the database service `S`.
 * @typeParam S - The database service.
 * @experimental
 */
export type ImportedRepositories<S> = {
  readonly [
    K in keyof Relkit.ImportedEntities as [Relkit.ImportedEntities[K]] extends [
      { readonly database: S },
    ]
      ? K
      : never
  ]: Relkit.ImportedEntities[K] extends { readonly entity: infer E }
    ? ImportedRepository<E>
    : never;
};

declare global {
  namespace Relkit {
    /**
     * The entities of imported services, by prefixed accessor, each with its entity and the
     * database service it is bound to. The generated context registry fills it.
     * @experimental
     */
    interface ImportedEntities {}
  }
}
