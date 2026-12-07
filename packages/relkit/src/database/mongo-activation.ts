/**
 * The start check of a `mongo()` entry: RelKit refuses a standalone MongoDB server (design
 * decision 21), since every invocation transaction there would fail at its first write with "does
 * not support retryable writes". A replica set, a single node included, and a sharded cluster's
 * `mongos` run transactions.
 */
import type { MikroORM } from "@mikro-orm/core";
import { DatabaseError } from "./database-errors.js";

/** The part of MikroORM's MongoDB connection the check reads. */
interface MongoConnectionPort {
  getDb(): { admin(): { command(command: object): Promise<Record<string, unknown>> } };
}

/**
 * Fails when the server of a `mongo()` entry cannot run transactions.
 * @param orm - The opened MikroORM instance of the entry.
 * @param entry - The entry key, for the message.
 * @returns Void for a replica set member or a `mongos`.
 * @throws DatabaseError `RELKIT_DB_TRANSACTIONS_REQUIRED` for a standalone server.
 */
export async function assertReplicaSet(orm: MikroORM, entry: string): Promise<void> {
  const connection = orm.em.getConnection() as unknown as MongoConnectionPort;
  const hello = await connection.getDb().admin().command({ hello: 1 });
  if (typeof hello.setName === "string" || hello.msg === "isdbgrid") return;
  throw new DatabaseError({
    code: "RELKIT_DB_TRANSACTIONS_REQUIRED",
    message: `RELKIT_DB_TRANSACTIONS_REQUIRED: database.${entry} is a standalone MongoDB server, which cannot run transactions; run MongoDB as a replica set (a single node is enough)`,
  });
}
