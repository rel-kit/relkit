/**
 * The audit trail's own entity (Labs): one `relkit_audit_records` row per audited key write, opened with a
 * service that registers an entity with `audit: true` and created by its migrations. It holds the
 * actor, the entity name, the action, the row's primary key, the field names, the function and
 * invocation, and the time; never another value. `key` is nullable, so records written before the
 * column existed stay readable. A `mongo()` entry gets an ObjectId key.
 * @experimental Labs: the audit trail can change in any release.
 */
import { defineEntity } from "./define-entity.js";

/** The audit trail's table, or collection on MongoDB. */
export const AUDIT_TABLE = "relkit_audit_records";

/**
 * The audit trail's entity for a dialect.
 * @param document - Whether the service opens a `mongo()` entry.
 * @returns The entity.
 */
export function auditEntity(document: boolean): object {
  return document ? MONGO_AUDIT : SQL_AUDIT;
}

const fields = (t: Parameters<Parameters<typeof defineEntity>[1]>[0]) => ({
  entity: t.string(),
  action: t.string(),
  key: t.json().nullable(),
  fields: t.json(),
  actor: t.string().nullable(),
  functionId: t.string().nullable(),
  invocationId: t.string().nullable(),
  at: t.datetime().default(() => new Date()),
});

const SQL_AUDIT = defineEntity("AuditRecord", (t) => ({ id: t.id("uuid"), ...fields(t) }), {
  table: AUDIT_TABLE,
});
const MONGO_AUDIT = defineEntity("AuditRecord", (t) => ({ id: t.id("objectId"), ...fields(t) }), {
  table: AUDIT_TABLE,
});
