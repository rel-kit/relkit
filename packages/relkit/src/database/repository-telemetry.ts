/**
 * Puts every method of a bound repository under its database span. A built-in method, or an
 * `extend` method that replaces one, keeps the built-in's label; any other `extend` method is
 * labelled `extension`, and the built-ins it calls get spans of their own beneath it. Writes
 * record their change counts on the span: `creates`, `updates` or `deletes` for a single-row
 * write, and the row count the database reports (`rows`) for a bulk method.
 */
import type { ExecutionWorkload } from "../contracts/operation.types.js";
import { observeDatabaseCall } from "./database-telemetry.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";
import type { RuntimeRepository } from "./repository.js";

/** The built-in methods and the counts their results carry. */
const BUILT_INS: Readonly<Record<string, ((value: unknown) => ExecutionWorkload) | undefined>> = {
  findOne: undefined,
  findOneOrFail: undefined,
  findMany: undefined,
  count: undefined,
  findNearest: (rows) => ({ rows: Array.isArray(rows) ? rows.length : 0 }),
  insert: () => ({ creates: 1 }),
  update: (row) => ({ updates: row === null ? 0 : 1 }),
  delete: (row) => ({ deletes: row === null ? 0 : 1 }),
  upsert: () => ({ rows: 1 }),
  insertMany: (count) => ({ rows: Number(count) }),
  updateMany: (count) => ({ rows: Number(count) }),
  deleteMany: (count) => ({ rows: Number(count) }),
};

/**
 * The call's label: the `label` of its arguments, when it is a string.
 * @param args - The call's arguments.
 * @returns The label, or undefined.
 */
function labelOf(args: readonly unknown[]): string | undefined {
  const label = (args[0] as { label?: unknown } | null | undefined)?.label;
  return typeof label === "string" ? label.slice(0, 120) : undefined;
}

/**
 * Wraps a repository's methods in their spans.
 * @param repository - The repository callers receive.
 * @param entity - The entity's name.
 * @param telemetry - The service's telemetry.
 * @returns The frozen repository with the same methods.
 */
export function observedRepository(
  repository: RuntimeRepository,
  entity: string,
  telemetry: DatabaseTelemetry,
): RuntimeRepository {
  const observed: RuntimeRepository = {};
  for (const [method, run] of Object.entries(repository)) {
    const builtIn = Object.hasOwn(BUILT_INS, method);
    const workload = BUILT_INS[method];
    observed[method] = (...args: unknown[]) => {
      const label = labelOf(args);
      return observeDatabaseCall(
        telemetry,
        { method, entity, builtIn, ...(label === undefined ? {} : { label }) },
        () => run(...args),
        workload,
      );
    };
  }
  return Object.freeze(observed);
}
