/**
 * `@relkit/mongodb/migrations`: the base class of a MongoDB migration. MongoDB has no schema diff,
 * so `relkit db migrate create` writes a blank class to fill by hand, with the search index of each
 * new vector index. A migration runs outside a transaction, since MongoDB builds indexes and search
 * indexes outside one. `createSearchIndex` waits until the index is queryable: MongoDB builds it in
 * the `mongot` process, and a search before then fails.
 */
import { Migration as MikroMigration } from "@mikro-orm/migrations-mongodb";
import type { MongoSearchIndex } from "relkit/database/server";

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
export abstract class Migration extends MikroMigration {
  /** MongoDB migrations run outside a transaction. */
  override isTransactional(): boolean {
    return false;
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
