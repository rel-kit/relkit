/**
 * `upsert` on MongoDB, on the session's transaction: when a document has the key, `update` is
 * applied to it; otherwise an `updateOne` with `upsert: true` and only `$setOnInsert` inserts
 * `create` with the key, so a concurrent insert of the same key leaves one document. MongoDB
 * refuses one field in both `$set` and `$setOnInsert`, so the two steps keep `create`'s values for
 * an insert and `update`'s for an existing document, as on SQL. It reads the document back.
 */
import type { EntitySchema } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { toRow, type PlainRow } from "./repository.js";

/** The driver method the upsert calls, on MikroORM's MongoDB driver. */
interface MongoDriverPort {
  nativeUpdate(
    entityName: unknown,
    where: object,
    data: object,
    options: Readonly<Record<string, unknown>>,
  ): Promise<unknown>;
}

/**
 * Inserts or updates one document by its key.
 * @param em - The session's entity manager, on MongoDB.
 * @param schema - The entity's MikroORM schema.
 * @param where - The key.
 * @param created - The insert values with the key and the generated values.
 * @param update - The update values with `updatedAt`.
 * @returns The document as a row.
 */
export async function mongoUpsert(
  em: SqlEntityManager,
  schema: EntitySchema,
  where: Readonly<Record<string, unknown>>,
  created: Readonly<Record<string, unknown>>,
  update: Readonly<Record<string, unknown>>,
): Promise<PlainRow | null> {
  if ((await em.count(schema, where as never)) > 0) {
    if (Object.keys(update).length > 0) await em.nativeUpdate(schema, where, update);
  } else {
    const driver = em.getDriver() as unknown as MongoDriverPort;
    await driver.nativeUpdate(schema.meta.class, { ...where }, created, {
      upsert: true,
      onConflictAction: "ignore",
      ctx: em.getTransactionContext(),
    });
  }
  return toRow(await em.findOne(schema, where as never, { disableIdentityMap: true }));
}
