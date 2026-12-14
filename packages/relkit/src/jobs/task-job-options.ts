/**
 * Validates and copies the `job` option of `defineTask` (design D12) with the checks `defineJob`
 * applies to the same fields: schedules and admission against the task's input, the client policy
 * against its progress and streams, and the connection as a stable profile name. The copy is frozen
 * with the task descriptor; the compiler reads it when it builds the task's implicit job.
 */
import { normalizeId } from "../contracts/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import { copyAdmission, copyClient } from "./job-validation.js";
import { copySchedules } from "./schedule-validation.js";

/** The fields `job` accepts. */
const TASK_JOB_FIELDS = new Set(["schedules", "admission", "client", "connection"]);

/** The schemas the job's policies are checked against. */
export interface TaskJobSchemas {
  readonly input: StandardSchemaV1;
  readonly inputWire?: StandardSchemaV1;
  readonly progress?: StandardSchemaV1;
  readonly streams?: Readonly<Record<string, StandardSchemaV1>>;
}

/**
 * Copies a task's `job` option.
 * @param value - The authored option, if any.
 * @param schemas - The task's input, stored input, progress and stream schemas.
 * @returns The validated copy, `connection` stored as `service` as on a job, or undefined.
 * @throws TypeError when the option is not an object, has another field, or a policy is invalid.
 */
export function copyTaskJob(
  value: unknown,
  schemas: TaskJobSchemas,
): Readonly<Record<string, unknown>> | undefined {
  if (value === undefined) return undefined;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("Task job must be an object");
  const options = value as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(options))
    if (!TASK_JOB_FIELDS.has(key))
      throw new TypeError(
        `"${key}" is not a task job option. Use schedules, admission, client or connection.`,
      );
  const canonical = schemas.inputWire ?? schemas.input;
  const schedules = copySchedules(options.schedules, {
    callerSchema: schemas.input,
    canonicalSchema: canonical,
  });
  const admission = copyAdmission(options.admission, canonical);
  const client = copyClient(options.client, {
    progress: schemas.progress,
    streams: schemas.streams,
  });
  const connection = options.connection;
  if (connection !== undefined && typeof connection !== "string")
    throw new TypeError("Task job connection must be a string");
  return {
    ...(schedules === undefined ? {} : { schedules }),
    ...(admission === undefined ? {} : { admission }),
    ...(client === undefined ? {} : { client }),
    ...(connection === undefined ? {} : { service: normalizeId(connection) }),
  };
}
