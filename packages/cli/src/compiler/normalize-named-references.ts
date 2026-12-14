/**
 * Resolves the references written as names (design D10) to the values the imports gave: a job's
 * `taskName`, a tool's `targetName`, an agent's named tools, a rate limit's `store`, a request
 * transform's name and a list of `declaredErrors`. Each name becomes the normalized value of the
 * descriptor whose stored ID has it, so every later pass (references, graph, jobs, manifest) sees the
 * shape an import produces and needs no name-specific code. It runs in the normalize pass, before
 * implicit jobs are discovered: a task a job names gets no implicit job. A name nothing has stays a
 * reference to itself, which the later checks report.
 */
import { add } from "./normalize-pass-utils.js";
import { schema } from "./normalize-schema-projection.js";
import { isRecord } from "./normalize-utils.js";
import { declaredErrorValues, indexByName, named, type NameIndex } from "./normalize-name-index.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";

/** The fields a job copies from its task. */
const TASK_FIELDS = "input output errors progress streams execution observation".split(" ");

/**
 * Rewrites every name reference of the workspace's descriptors in place of their values.
 * @param work - Normalization state; descriptor values are owned copies at this point.
 */
export function resolveNamedReferences(work: NormalizationWork): void {
  // Error lists first, so a task, function or route target copied below has its errors.
  const errors = indexByName(work.descriptors);
  const withErrors = work.descriptors.map((descriptor) => {
    if (!isRecord(descriptor.value)) return descriptor;
    const value = { ...descriptor.value };
    resolveErrors(work, errors, descriptor, value);
    return { ...descriptor, value };
  });
  const index = indexByName(withErrors);
  work.descriptors = withErrors.map((descriptor) => {
    if (!isRecord(descriptor.value)) return descriptor;
    const value = { ...descriptor.value };
    resolveDescriptor(work, index, descriptor, value);
    return { ...descriptor, value };
  });
}

/**
 * Gives a value whose error list holds names (`declaredErrors`) the errors those names have.
 * @param work - Normalization state, for a missing error's diagnostic.
 * @param index - Descriptors by kind and name.
 * @param descriptor - The declaring descriptor.
 * @param value - The value, rewritten in place.
 */
function resolveErrors(
  work: NormalizationWork,
  index: NameIndex,
  descriptor: NormalizedDescriptor,
  value: Record<string, unknown>,
): void {
  if (!Array.isArray(value.declaredErrors)) return;
  value.errors = declaredErrorValues(index, value.declaredErrors, (entry) =>
    add(
      work,
      descriptor,
      NORMALIZE_CODES.missingTarget,
      `"${descriptor.id}" declares error "${entry}", which no error has.`,
    ),
  );
}

/**
 * Resolves the name references one descriptor declares, its error list aside.
 * @param work - Normalization state, for diagnostics.
 * @param index - Descriptors by kind and name, their error lists resolved.
 * @param descriptor - The declaring descriptor.
 * @param value - Its value, rewritten in place.
 */
function resolveDescriptor(
  work: NormalizationWork,
  index: NameIndex,
  descriptor: NormalizedDescriptor,
  value: Record<string, unknown>,
): void {
  if (descriptor.kind === "job" && typeof value.taskName === "string")
    resolveJobTask(work, index, descriptor, value, value.taskName);
  if (descriptor.kind === "tool" && typeof value.targetName === "string") {
    const fn = named(index, "function", value.targetName);
    value.target = fn === undefined ? self("function", value.targetName) : functionTarget(fn);
  }
  if (descriptor.kind === "agent" && Array.isArray(value.tools)) resolveAgentTools(index, value);
  if (descriptor.kind === "route") {
    if (isRecord(value.rateLimit) && typeof value.rateLimit.store === "string") {
      const cache = named(index, "cache", value.rateLimit.store);
      // `storeName` keeps the name, so the manifest binds nothing through the store.
      value.rateLimit = {
        ...value.rateLimit,
        store: cache?.value ?? self("cache", value.rateLimit.store),
        storeName: value.rateLimit.store,
      };
    }
    if (value.request !== undefined) value.request = resolveTransforms(index, value.request);
  }
}

/**
 * Gives a job the task its name has, with the fields a job copies from its task.
 * @param work - Normalization state, for diagnostics.
 * @param index - Descriptors by kind and name.
 * @param job - The job.
 * @param value - Its value, rewritten in place.
 * @param name - The task's name.
 */
function resolveJobTask(
  work: NormalizationWork,
  index: NameIndex,
  job: NormalizedDescriptor,
  value: Record<string, unknown>,
  name: string,
): void {
  const task = named(index, "task", name);
  if (task === undefined || !isRecord(task.value)) {
    for (const field of ["task", ...TASK_FIELDS]) delete value[field];
    value.task = self("task", name);
    add(
      work,
      job,
      NORMALIZE_CODES.missingTarget,
      `Job "${job.id}" names task "${name}", which no task has.`,
    );
    return;
  }
  value.task = task.value;
  for (const field of TASK_FIELDS) {
    if (task.value[field] === undefined) delete value[field];
    else value[field] = task.value[field];
  }
}

/**
 * Replaces each named tool entry of an agent with the bound tool's reference, in its tools and its
 * client contract.
 * @param index - Descriptors by kind and name.
 * @param value - The agent's value, rewritten in place.
 */
function resolveAgentTools(index: NameIndex, value: Record<string, unknown>): void {
  const tools = new Map<string, NormalizedDescriptor | undefined>();
  value.tools = (value.tools as readonly unknown[]).map((entry) => {
    if (!isNamedToolEntry(entry)) return entry;
    const tool = named(index, "tool", entry.name);
    tools.set(entry.name, tool);
    return { ref: { kind: "tool", id: tool?.id ?? entry.name } };
  });
  const contract = value.clientContract;
  if (tools.size === 0 || !isRecord(contract) || !Array.isArray(contract.tools)) return;
  value.clientContract = {
    ...contract,
    tools: contract.tools.map((entry) => {
      if (!isRecord(entry) || typeof entry.id !== "string" || !tools.has(entry.id)) return entry;
      const tool = tools.get(entry.id);
      if (tool === undefined) return entry;
      const target = toolTarget(index, tool);
      return {
        ...entry,
        id: tool.id,
        input: clientSchema(target?.input) ?? entry.input,
        output: clientSchema(target?.output) ?? entry.output,
      };
    }),
  };
}

/** A tool's target, whether imported or named, for the schemas an agent's client contract shows. */
function toolTarget(
  index: NameIndex,
  tool: NormalizedDescriptor,
): Record<string, unknown> | undefined {
  if (!isRecord(tool.value)) return undefined;
  if (typeof tool.value.targetName === "string") {
    const fn = named(index, "function", tool.value.targetName);
    return fn === undefined ? undefined : functionTarget(fn);
  }
  return isRecord(tool.value.target) ? tool.value.target : undefined;
}

/** The JSON Schema the client contract shows for a schema, as `defineAgent` projects an import's. */
function clientSchema(value: unknown): unknown {
  if (value === undefined) return undefined;
  const result = schema(value);
  return result.ok ? result.schema : undefined;
}

/**
 * Recognizes the entry `defineAgent` makes for a tool listed by name: exactly a `name` and a `ref`
 * (a getter the snapshot marks), unlike a native SDK tool, which also has a `name`.
 * @param entry - One agent tool, as the snapshot gives it.
 * @returns Whether the entry stands for a tool's name.
 */
function isNamedToolEntry(entry: unknown): entry is { readonly name: string } {
  if (!isRecord(entry) || typeof entry.name !== "string" || !isRecord(entry.ref)) return false;
  const keys = Object.keys(entry).sort();
  return keys.length === 2 && keys[0] === "name" && keys[1] === "ref";
}

/**
 * Rewrites request transforms that name a transform to its stored ID; a stored ID stays as written.
 * @param index - Descriptors by kind and name.
 * @param node - A request mapping, walked recursively.
 * @returns The mapping, a new object where something changed.
 */
function resolveTransforms(index: NameIndex, node: unknown): unknown {
  if (Array.isArray(node)) return node.map((entry) => resolveTransforms(index, entry));
  if (!isRecord(node)) return node;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(node)) next[key] = resolveTransforms(index, child);
  if (node.kind === "transform" && typeof node.transformId === "string") {
    const byId = index.get("transform-id")?.get(node.transformId);
    const byName = named(index, "transform", node.transformId);
    if (byId === undefined && byName !== undefined) next.transformId = byName.id;
  }
  return next;
}

/** The target value an imported function gives a tool. */
function functionTarget(fn: NormalizedDescriptor): Record<string, unknown> {
  const value = isRecord(fn.value) ? fn.value : {};
  return {
    ref: { kind: "function", id: fn.id },
    input: value.input,
    output: value.output,
    ...(value.errors === undefined ? {} : { errors: value.errors }),
  };
}

/** A reference to a name nothing has, which the reference checks report as missing. */
function self(kind: string, name: string): Record<string, unknown> {
  return { ref: { kind, id: name } };
}
