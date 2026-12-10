/**
 * Refuses, when a service opens, what its entry's database cannot hold, before any connection:
 * RelKit wraps what MikroORM offers for a database and builds nothing it does not. A view on a
 * `mongo()` entry has no SQL to run, and a materialized view needs Postgres. An application entity
 * named `AuditRecord`, or on the table `relkit_audit_records`, would take the place of the audit
 * trail's own entity in a service that audits. `openMigrations` opens the service the same way, so
 * a migration is refused too.
 */
import { AUDIT_TABLE } from "./audit-entity.js";
import { databaseError } from "./database-errors.js";
import { entityRuntimeOf } from "./define-entity.js";
import type { DatabaseDialect } from "./session.types.js";

/**
 * Fails a service whose entities its entry's database cannot hold.
 * @param entities - The service's entities.
 * @param dialect - The entry's dialect.
 * @param entry - The entry's key, for the message.
 * @throws DatabaseError `RELKIT_DB_VIEW_DIALECT` for a view on a `mongo()` entry or a materialized
 * view off Postgres.
 * @throws DatabaseError `RELKIT_DB_AUDIT_NAME` for an entity that takes the audit trail's name or
 * table in a service with an audited entity.
 */
export function assertDialectCapabilities(
  entities: Readonly<Record<string, object>>,
  dialect: DatabaseDialect,
  entry: string,
): void {
  const records = Object.values(entities).map((entity) => entityRuntimeOf(entity));
  for (const record of records) {
    const kind = record.view?.kind;
    if (kind === undefined) continue;
    if (dialect === "mongo")
      throw databaseError(
        "RELKIT_DB_VIEW_DIALECT",
        `View ${record.name} is declared in a service of database.${entry}, a mongo() entry, which holds no view`,
        record.name,
      );
    if (kind === "materialized" && dialect !== "postgres")
      throw databaseError(
        "RELKIT_DB_VIEW_DIALECT",
        `View ${record.name} is materialized, and database.${entry} is ${dialect}(), which has no materialized views`,
        record.name,
      );
  }
  if (!records.some((record) => record.audit === true)) return;
  for (const record of records)
    if (record.name === "AuditRecord" || record.table === AUDIT_TABLE)
      throw databaseError(
        "RELKIT_DB_AUDIT_NAME",
        `Entity ${record.name} on the table ${record.table} takes the place of the audit trail's entity AuditRecord on ${AUDIT_TABLE}`,
        record.name,
      );
}
