import { FunctionInputError } from "./function-input-error.js";
import { isRef, type DescriptorKind } from "../contracts/index.js";
import { Effect } from "effect";
import type { FunctionDependencies, FunctionDependencyMap } from "./types.js";
import { functionTry, runFunctionSync } from "./function-observability.js";

/** Descriptor kind each dependency map holds. */
const dependencyKinds: Readonly<Record<keyof FunctionDependencyMap, DescriptorKind>> = {
  functions: "function",
  events: "event",
  channels: "channel",
  databases: "service",
  tasks: "task",
  jobs: "job",
  buckets: "bucket",
  cache: "cache",
  agents: "agent",
  emails: "email",
  pdfs: "pdf",
};

/**
 * Kinds only the list form has: constants and prompts are ambient in the earlier form, and hooks of an
 * exported service and notifications (Labs) are named, never imported.
 */
const listOnlyKinds: ReadonlySet<string> = new Set([
  "constants",
  "prompts",
  "hooks",
  "notifications",
]);

/** Validates and freezes a dependency map through Effect.
 * @param dependencies - Optional named dependencies.
 * @returns Frozen copy or tagged validation failure.
 * @example Effect.runSync(copyDependenciesEffect({ buckets: { uploads } }));
 */
export const copyDependenciesEffect = Effect.fn("functions.function.copy-dependencies")(
  <D extends FunctionDependencies>(
    dependencies: D | undefined,
  ): Effect.Effect<D | undefined, import("./function-observability.js").FunctionOperationError> =>
    functionTry("function.copy-dependencies", () => {
      if (dependencies === undefined) return undefined;
      if (!isRecord(dependencies))
        throw new FunctionInputError("Function dependencies must be an object");
      for (const name of Object.keys(dependencies)) {
        if (!Object.hasOwn(dependencyKinds, name) && !listOnlyKinds.has(name))
          throw new FunctionInputError(`Unsupported function dependency map "${name}"`);
      }
      const values = Object.values(dependencies).filter((value) => value !== undefined);
      const lists = values.filter(Array.isArray).length;
      if (lists > 0 && lists < values.length)
        throw new FunctionInputError(
          "Function dependencies mix lists of names and maps of descriptors; use lists for every kind",
        );
      // The list form names its dependencies; the application resolves each name when it binds.
      if (lists > 0) return copyLists(dependencies) as D;
      const result: Record<string, unknown> = {};
      for (const [name, kind] of Object.entries(dependencyKinds)) {
        const map = (dependencies as Readonly<Record<string, unknown>>)[name];
        if (map === undefined) continue;
        if (!isRecord(map))
          throw new FunctionInputError(`Function dependency map "${name}" must be an object`);
        const copied: Record<string, unknown> = {};
        for (const [client, target] of Object.entries(map)) {
          if (!isRecord(target) || !isRef(target.ref, kind)) {
            throw new FunctionInputError(`Invalid ${name} dependency "${client}"`);
          }
          if (name === "functions" && target.invocationMode === "event-only")
            throw new FunctionInputError(
              `Function dependency "${client}" is event-only and cannot be called`,
            );
          copied[client] = target;
        }
        result[name] = Object.freeze(copied);
      }
      return Object.freeze(result) as D;
    }),
);

/** Copies and validates function dependencies.
 * @param dependencies - Optional named dependencies.
 * @returns Frozen dependency maps.
 * @throws TypeError for unsupported or malformed references.
 * @example copyDependencies({ buckets: { uploads } });
 */
export function copyDependencies<D extends FunctionDependencies>(
  dependencies: D | undefined,
): D | undefined {
  return runFunctionSync(copyDependenciesEffect(dependencies));
}

/** Rejects the removed `publishes` option with the form that replaces it.
 * @param publishes - Value an authored definition passed as `publishes`.
 * @returns Nothing when the option is absent.
 * @throws FunctionInputError when the option is present.
 * @example rejectPublishes(options.publishes);
 */
export function rejectPublishes(publishes: unknown): void {
  if (publishes !== undefined)
    throw new FunctionInputError(
      "`publishes` was removed; declare each event under `dependencies.events` and publish it with `ctx.events.<name>.publish(payload)`",
    );
}

/** Freezes each list of names; every entry must be a non-empty string. */
function copyLists(
  dependencies: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const result: Record<string, readonly string[]> = {};
  for (const [kind, list] of Object.entries(dependencies)) {
    if (list === undefined) continue;
    if (!Array.isArray(list) || !list.every((name) => typeof name === "string" && name !== ""))
      throw new FunctionInputError(`Function dependency list "${kind}" must list names`);
    result[kind] = Object.freeze([...(list as readonly string[])]);
  }
  return Object.freeze(result);
}

function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
