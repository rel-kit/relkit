/**
 * Opens the read replicas of an entry (Labs): one MikroORM instance per replica URL, with the
 * primary's driver and pool settings and its own entity schemas, so a read function's entity
 * manager runs on that replica's connection only. The replicas are opened with the primary, and a
 * replica that cannot connect fails the activation.
 * @experimental Labs: read replicas can change in any release.
 */
import type { EntitySchema, MikroORM, Options } from "@mikro-orm/core";
import type { DatabaseConnection } from "./database-connection.js";
import type { EntityRuntime } from "./define-entity.types.js";
import type { ReplicaSet } from "./replica-session.js";
import type { DatabaseDialect } from "./session.types.js";

/** The longest bounded wait an entry may set, in milliseconds. */
const MAX_WAIT_MS = 5_000;

/**
 * Opens an entry's replicas.
 * @param primary - The primary's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @param connection - The resolved entry, with its replica URLs.
 * @param settings - The primary's MikroORM settings.
 * @param schemas - The primary's entity schemas, shared so a repository's schema is known there.
 * @returns The replica set, or undefined when the entry names no replica.
 * @throws TypeError for replicas on a SQLite entry or an invalid wait.
 */
export async function openReplicas(
  primary: MikroORM,
  dialect: DatabaseDialect,
  connection: DatabaseConnection,
  settings: Partial<Options>,
  schemas: ReadonlyMap<EntityRuntime, EntitySchema>,
): Promise<ReplicaSet | undefined> {
  const urls = connection.replicas ?? [];
  if (urls.length === 0) return undefined;
  if (dialect === "sqlite")
    throw new TypeError(`database.${connection.entry} is sqlite(), which has no replicas`);
  const waitMs = connection.replicaWaitMs ?? 0;
  if (!Number.isInteger(waitMs) || waitMs < 0 || waitMs > MAX_WAIT_MS)
    throw new TypeError(`database.${connection.entry} replicaWaitMs must be 0 to ${MAX_WAIT_MS}`);
  const core = await import("@mikro-orm/core");
  const { driverOptions: _driverOptions, dbName: _dbName, ...shared } = settings as Options;
  const opened: { readonly name: string; readonly orm: MikroORM }[] = [];
  try {
    for (const [index, url] of urls.entries()) {
      const orm = await core.MikroORM.init({
        ...shared,
        clientUrl: url,
        entities: [...schemas.values()],
        allowGlobalContext: false,
        debug: false,
        preferReadReplicas: false,
      } as Options);
      opened.push({ name: `${connection.entry}.replicas[${index}]`, orm });
    }
  } catch (error) {
    await Promise.all(opened.map(({ orm }) => orm.close(true)));
    throw error;
  }
  return Object.freeze({ entry: connection.entry, dialect, primary, replicas: opened, waitMs });
}
