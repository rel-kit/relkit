/**
 * `@relkit/mongodb/migrations`: the base class of a MongoDB migration. MongoDB has no schema diff,
 * so `relkit db migrate create` writes a blank class to fill by hand, with the search index of each
 * new vector index. A migration runs outside a transaction, since MongoDB builds indexes and search
 * indexes outside one. `createSearchIndex` waits until the index is queryable: MongoDB builds it in
 * the `mongot` process, and a search before then fails. The class is declared by RelKit and wraps
 * MikroORM's own migration in a private field, so a migration file compiles against RelKit and the
 * MongoDB driver alone.
 */
import { Migration as MikroMigration } from "@mikro-orm/migrations-mongodb";
import type { Collection, Db, Document } from "mongodb";
import type { MongoSearchIndex } from "relkit/database/server";

/** MikroORM's migration, with the `up` it requires; RelKit's migration holds the real one. */
class WrappedMigration extends MikroMigration {
  override async up(): Promise<void> {}
}

/** How long `createSearchIndex` waits for an index to become queryable, in milliseconds. */
const QUERYABLE_TIMEOUT_MS = 300_000;
/** How often it asks. */
const POLL_MS = 1_000;

/**
 * A MongoDB migration of a database service.
 * @example
 * ```ts
 * import { Migration } from "@relkit/mongodb/migrations";
 * export class Migration20261207000000 extends Migration {
 *   override async up(): Promise<void> {
 *     await this.getCollection("articles").updateMany({}, { $set: { status: "draft" } });
 *   }
 * }
 * ```
 * @category Database
 * @since 0.13.0
 */
export abstract class Migration {
  /** The name the migration log records; the generator sets it to the class name. */
  name?: string;
  readonly #wrapped: MikroMigration;

  /**
   * RelKit constructs a migration when it runs it; a migration file declares no constructor.
   * @param runtime - What RelKit passes to the migration it runs.
   */
  constructor(...runtime: readonly unknown[]) {
    const wrapped = new WrappedMigration(runtime[0] as never, runtime[1] as never);
    this.#wrapped = wrapped;
    // What MikroORM's runner calls on a migration, kept off the declared class.
    const hidden = { enumerable: false, configurable: true, writable: true };
    Object.defineProperties(this, {
      reset: { ...hidden, value: () => wrapped.reset() },
      setTransactionContext: {
        ...hidden,
        value: (context: never) => wrapped.setTransactionContext(context),
      },
    });
  }

  /** Applies the migration. */
  abstract up(): Promise<void>;

  /**
   * Reverts the migration. Without an override, the migration cannot be reverted.
   * @throws Error when the migration has no `down`.
   */
  async down(): Promise<void> {
    throw new Error("This migration cannot be reverted");
  }

  /**
   * MongoDB migrations run outside a transaction.
   * @returns `false`.
   */
  isTransactional(): boolean {
    return false;
  }

  /**
   * The MongoDB driver's database of the service's entry.
   * @returns The `Db` of the `mongodb` package.
   */
  getDb(): Db {
    return this.#wrapped.getDb();
  }

  /**
   * A collection of the service's database.
   * @typeParam Schema - The shape of its documents.
   * @param name - The collection name.
   * @returns The `Collection` of the `mongodb` package.
   */
  getCollection<Schema extends Document = Document>(name: string): Collection<Schema> {
    return this.#wrapped.getCollection<Schema>(name);
  }

  /**
   * Creates a vector search index and waits until MongoDB reports it queryable. The collection is
   * created first when it does not exist yet.
   * @param index - The collection, the index name and its definition.
   * @returns Completion, once the index is queryable.
   * @throws Error when the index is not queryable within five minutes.
   */
  async createSearchIndex(index: MongoSearchIndex): Promise<void> {
    const db = this.getDb();
    const existing = await db.listCollections({ name: index.collection }).toArray();
    if (existing.length === 0) await db.createCollection(index.collection);
    const collection = db.collection(index.collection);
    await collection.createSearchIndex({
      name: index.name,
      type: index.type,
      definition: index.definition as never,
    });
    const deadline = Date.now() + QUERYABLE_TIMEOUT_MS;
    for (;;) {
      const [found] = await collection.listSearchIndexes(index.name).toArray();
      if ((found as { queryable?: boolean } | undefined)?.queryable === true) return;
      if (Date.now() > deadline)
        throw new Error(
          `Search index ${index.name} on ${index.collection} is not queryable after ${QUERYABLE_TIMEOUT_MS / 1_000} s`,
        );
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  /**
   * Drops a search index.
   * @param collection - The collection.
   * @param name - The index name.
   * @returns Completion.
   */
  async dropSearchIndex(collection: string, name: string): Promise<void> {
    await this.getDb().collection(collection).dropSearchIndex(name);
  }
}
