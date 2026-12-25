import { isDeclaredErrorList } from "../functions/declared-error-names.js";
import { isErrorDescriptor } from "../functions/index.js";
import { isRef } from "../contracts/index.js";
import { nameOfStoredId } from "../contracts/names.js";
import type { ErrorDescriptorAny } from "../functions/index.js";
import type { StandardSchemaV1 } from "../schema/index.js";
import { assertJobName } from "./job-name.js";
import type { TaskDependencies, TaskStreamSchemas } from "./task-types.js";
import { assertSchema } from "./task-validation-value.js";

/** Copies declared task dependencies by supported kind and stable name.
 * @param value - Candidate dependency maps.
 * @returns Frozen dependency maps or undefined when absent.
 * @throws TypeError for unsupported kinds or invalid references.
 * @example copyDependencies({ jobs: { send: jobRef } });
 */
export function copyDependencies<Dependencies extends TaskDependencies>(
  value: unknown,
): Dependencies | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw new TypeError("Task dependencies must be an object");
  const kinds = {
    functions: "function",
    events: "event",
    channels: "channel",
    databases: "service",
    tasks: "task",
    jobs: "job",
    agents: "agent",
    buckets: "bucket",
    cache: "cache",
    emails: "email",
    pdfs: "pdf",
  } as const;
  // Hooks of an exported service and notifications (Labs) are named, never imported, so they are
  // list-only too.
  const listOnly = new Set(["constants", "prompts", "hooks", "notifications"]);
  if (Object.keys(value).some((category) => !(category in kinds) && !listOnly.has(category))) {
    throw new TypeError("Task dependencies contain an unsupported category");
  }
  // The list form names its dependencies (design D3); the application resolves each when it binds.
  const values = Object.values(value).filter((entry) => entry !== undefined);
  const lists = values.filter(Array.isArray).length;
  if (lists > 0 && lists < values.length)
    throw new TypeError(
      "Task dependencies mix lists of names and maps of descriptors; use lists for every kind",
    );
  if (lists > 0) return copyLists(value) as unknown as Dependencies;
  if (Object.keys(value).some((category) => listOnly.has(category)))
    throw new TypeError(
      "Task dependencies list constants, prompts, hooks and notifications only in the list form",
    );
  const result: Record<string, Readonly<Record<string, unknown>>> = {};
  for (const [category, kind] of Object.entries(kinds)) {
    const map = value[category];
    if (map === undefined) continue;
    if (!isRecord(map)) throw new TypeError(`Task dependency map "${category}" must be an object`);
    const copied: Record<string, unknown> = {};
    for (const [name, target] of Object.entries(map)) {
      assertJobName(name, `task ${category} dependency name`);
      if (!isRecord(target) || !isRef(target.ref, kind)) {
        throw new TypeError(`Invalid ${category} dependency "${name}"`);
      }
      copied[name] = target;
    }
    result[category] = Object.freeze(copied);
  }
  return Object.freeze(result) as unknown as Dependencies;
}
/** Copies unique declared task error descriptors.
 * @param value - Candidate error list.
 * @returns Frozen descriptors or undefined when absent.
 * @throws TypeError for invalid descriptors or duplicate IDs.
 * @example copyErrors([notFoundError]);
 */
// A list may hold names (design D10); `defineNamedErrors` resolves them on the descriptor.
export function copyErrors(value: unknown): readonly ErrorDescriptorAny[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || !isDeclaredErrorList(value, isErrorDescriptor)) {
    throw new TypeError("Task errors must be declared error descriptors or their names");
  }
  // Compared as names: `"orders.notFound"` and an error whose stored ID is `orders.not-found` are one.
  const keys = value.map((entry) => nameOfStoredId(typeof entry === "string" ? entry : entry.id));
  if (new Set(keys).size !== value.length) {
    throw new TypeError("Task errors must have unique IDs");
  }
  return Object.freeze([...value]) as readonly ErrorDescriptorAny[];
}
/** Copies named task streams with Standard Schema validators.
 * @param value - Candidate stream schema map.
 * @returns Frozen stream schemas or undefined when absent.
 * @throws TypeError for invalid stream names or validators.
 * @example copyStreams({ events: eventSchema });
 */
export function copyStreams(value: unknown): TaskStreamSchemas | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) throw new TypeError("Task streams must be an object");
  const result: Record<string, StandardSchemaV1> = {};
  for (const [name, schema] of Object.entries(value)) {
    assertJobName(name, "task stream name");
    assertSchema(schema, `task stream "${name}"`);
    result[name] = schema;
  }
  return Object.freeze(result);
}

/** Copies the list form: each kind a list of non-empty names. */
function copyLists(value: Record<string, unknown>): Readonly<Record<string, readonly string[]>> {
  const result: Record<string, readonly string[]> = {};
  for (const [kind, list] of Object.entries(value)) {
    if (list === undefined) continue;
    if (!Array.isArray(list) || !list.every((name) => typeof name === "string" && name !== ""))
      throw new TypeError(`Task dependency list "${kind}" must list names`);
    result[kind] = Object.freeze([...(list as readonly string[])]);
  }
  return Object.freeze(result);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function hasOwn(value: object, key: PropertyKey): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}
