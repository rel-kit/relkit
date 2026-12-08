/**
 * Entity hooks and the audit trail (Labs). The key writes of an entity with hooks or `audit: true`
 * run in one savepoint of their own (a transaction of their own outside an invocation): the
 * `before` hook, the write, the `after` hook and the audit record. A hook that throws fails the
 * write with `RELKIT_DB_HOOK_FAILED`, names the entity and the hook on the write's span, and the
 * savepoint undoes the write and its audit record. Each hook run is a `relkit.database.hook` span
 * with the entity and the hook name, so telemetry counts runs per entity and hook. An audit record
 * names the actor (from `context.auth`), the entity, the action, the row's primary key and the fields
 * the write set; it holds no other value.
 * @experimental Labs: entity hooks and the audit trail can change in any release.
 */
import type { EntitySchema } from "@mikro-orm/core";
import { currentExecutionContext } from "../invocation/dispatcher-scope.js";
import { frameworkTrace } from "../invocation/public-trace.js";
import { DatabaseError } from "./database-errors.js";
import type { EntityRuntime } from "./define-entity.types.js";
import type { AnyField, JsonValue } from "./fields.types.js";
import type { RuntimeRepository } from "./repository.js";
import type { RepositoryBinding, SessionPort } from "./session.types.js";

/** The key writes that run hooks and write audit records. */
const ACTIONS = {
  insert: "Insert",
  update: "Update",
  upsert: "Upsert",
  delete: "Delete",
} as const;

type Action = keyof typeof ACTIONS;

/** The arguments of a key write, as the run time sees them. */
type WriteArgs = Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>>;

/**
 * Wraps the key writes of an entity with hooks or an audit trail.
 * @param binding - The entity and its session.
 * @param writes - Builds the write methods on a session.
 * @returns The write methods; unchanged when the entity has neither.
 */
export function lifecycleWrites(
  binding: RepositoryBinding,
  writes: (binding: RepositoryBinding) => RuntimeRepository,
): RuntimeRepository {
  const { record } = binding;
  const plain = writes(binding);
  if (record.hooks === undefined && record.audit !== true) return plain;
  const wrapped: RuntimeRepository = { ...plain };
  for (const action of Object.keys(ACTIONS) as Action[])
    wrapped[action] = (args: WriteArgs) => {
      const actor = binding.session.actor;
      return binding.session.transaction(async (inner) => {
        const scoped = writes({ ...binding, session: inner });
        await runHook(binding, `before${ACTIONS[action]}`, args);
        const row = (await scoped[action]!(args)) as Readonly<Record<string, unknown>> | null;
        await runHook(binding, `after${ACTIONS[action]}`, { row });
        if (record.audit === true && binding.audit !== undefined && row !== null)
          await writeAudit(inner, binding.audit, {
            entity: record.name,
            action,
            key: primaryKey(record, row),
            fields: changedFields(action, args, row),
            actor: (await actor?.()) ?? null,
          });
        return row;
      });
    };
  return Object.freeze(wrapped);
}

/**
 * Runs one hook under its span; a failure becomes `RELKIT_DB_HOOK_FAILED`.
 * @param binding - The entity and its session.
 * @param name - The hook name.
 * @param args - What the hook receives.
 */
async function runHook(binding: RepositoryBinding, name: string, args: object): Promise<void> {
  const hook = binding.record.hooks?.[name];
  if (hook === undefined) return;
  const entity = binding.record.name;
  try {
    await frameworkTrace.span(
      "relkit.database.hook",
      {
        kind: "internal",
        attributes: { "relkit.database.entity": entity, "relkit.database.hook": name },
      },
      async () => hook(args),
    );
  } catch (cause) {
    // Set on the write's span, which the failure ends.
    frameworkTrace.setAttributes({ "relkit.database.hook": `${entity}.${name}` });
    throw new DatabaseError({
      code: "RELKIT_DB_HOOK_FAILED",
      message: `RELKIT_DB_HOOK_FAILED: the ${name} hook of ${entity} failed; the write was undone`,
      entity,
      cause: cause instanceof Error ? cause : new Error(String(cause)),
    });
  }
}

/**
 * The names of the fields a write set: every field of an inserted row, the `data` of an update, the
 * `create` or `update` of an upsert, and none for a delete.
 * @param action - The write.
 * @param args - Its arguments.
 * @param row - The row it wrote.
 * @returns The sorted field names.
 */
function changedFields(
  action: Action,
  args: WriteArgs,
  row: Readonly<Record<string, unknown>>,
): string[] {
  if (action === "insert") return Object.keys(row).sort();
  if (action === "update") return Object.keys(args.data ?? {}).sort();
  if (action === "upsert")
    return [
      ...new Set([...Object.keys(args.create ?? {}), ...Object.keys(args.update ?? {})]),
    ].sort();
  return [];
}

/**
 * The primary key of the row a write touched, by field name: the one value an audit record holds.
 * It is read from the written row, so a write addressed by another unique key, such as an email,
 * records the primary key and not that value.
 * @param record - The entity.
 * @param row - The row the write returned.
 * @returns The key as JSON; a `bigint` and a date as text.
 */
function primaryKey(
  record: EntityRuntime,
  row: Readonly<Record<string, unknown>>,
): Record<string, JsonValue> {
  const key: Record<string, JsonValue> = {};
  for (const [name, field] of Object.entries(record.fields)) {
    if (typeof field === "function" || !(field as AnyField).spec.primary) continue;
    const value = row[name];
    key[name] =
      typeof value === "bigint"
        ? value.toString()
        : value instanceof Date
          ? value.toISOString()
          : ((value ?? null) as JsonValue);
  }
  return key;
}

/**
 * Inserts one audit record in the write's savepoint.
 * @param session - The write's session.
 * @param schema - The audit trail's schema.
 * @param record - The entity, the action, the row's key, the field names and the actor.
 */
async function writeAudit(
  session: SessionPort,
  schema: EntitySchema,
  record: {
    readonly entity: string;
    readonly action: Action;
    readonly key: Readonly<Record<string, JsonValue>>;
    readonly fields: readonly string[];
    readonly actor: string | null;
  },
): Promise<void> {
  const execution = currentExecutionContext();
  await session.write(async (em) => {
    const row = em.create(schema, {
      ...record,
      fields: [...record.fields],
      functionId: execution?.functionId ?? null,
      invocationId: execution?.invocationId ?? null,
    } as never);
    await em.persist(row).flush();
  });
}
