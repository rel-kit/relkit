/**
 * Reports a cycle of function calls declared by name (design D11): `RELKIT_DEPENDENCY_CYCLE`, always an
 * error, once per cycle, with its path. Whole-service entries count with every edge they give, and a
 * map entry counts as one call, so a cycle through both forms is found.
 */
import { add } from "./normalize-pass-support.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";
import { isRecord, refId } from "./normalize-utils.js";
import { listedEntries } from "./dependency-lists.js";

interface Call {
  readonly to: string;
  /** Whether a whole-service entry gave the call. */
  readonly whole: boolean;
}

/**
 * Finds the cycles among functions that list functions by name.
 * @param work - Normalization state; findings append to its diagnostics.
 */
export function checkDependencyCycles(work: NormalizationWork): void {
  const functions = new Map<string, NormalizedDescriptor>();
  const calls = new Map<string, Call[]>();
  for (const descriptor of work.descriptors) {
    if (descriptor.kind !== "function") continue;
    functions.set(descriptor.id, descriptor);
    const value = isRecord(descriptor.value) ? descriptor.value : {};
    const entries = listedEntries(value.dependencies, work, descriptor.id) ?? [];
    // A map entry is a call too: a list-form function and a map-form one can call each other.
    const mapped =
      isRecord(value.dependencies) && isRecord(value.dependencies.functions)
        ? Object.values(value.dependencies.functions).flatMap((target) => {
            const id = refId(target);
            return id === undefined ? [] : [{ to: id, whole: false }];
          })
        : [];
    calls.set(descriptor.id, [
      ...mapped,
      ...entries
        .filter(({ kind }) => kind === "functions")
        .flatMap(({ service, targets }) => targets.map(({ id }) => ({ to: id, whole: service }))),
    ]);
  }
  for (const component of components(calls)) {
    const start = component[0]!;
    const path = cycleFrom(start, new Set(component), calls);
    if (path === undefined) continue;
    const whole = path.some((call) => call.whole);
    add(
      work,
      functions.get(start)!,
      NORMALIZE_CODES.dependencyCycle,
      `Functions call each other in a cycle: ${[start, ...path.map(({ to }) => to)].join(" -> ")}.`,
      "error",
      undefined,
      whole
        ? "A whole-service entry is on the path: name the functions each one calls, and leave one call out."
        : "Move the shared work into a function both call, or leave one call out.",
    );
  }
}

/** The strongly connected components, each sorted, in a stable order (Tarjan). */
function components(calls: ReadonlyMap<string, readonly Call[]>): readonly string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const found: string[][] = [];
  const visit = (node: string): void => {
    index.set(node, index.size);
    low.set(node, index.get(node)!);
    stack.push(node);
    onStack.add(node);
    for (const { to } of calls.get(node) ?? []) {
      if (!calls.has(to)) continue;
      if (!index.has(to)) {
        visit(to);
        low.set(node, Math.min(low.get(node)!, low.get(to)!));
      } else if (onStack.has(to)) low.set(node, Math.min(low.get(node)!, index.get(to)!));
    }
    if (low.get(node) !== index.get(node)) return;
    const component: string[] = [];
    let member: string;
    do {
      member = stack.pop()!;
      onStack.delete(member);
      component.push(member);
    } while (member !== node);
    found.push(component.sort());
  };
  for (const node of [...calls.keys()].sort()) if (!index.has(node)) visit(node);
  return found.sort((left, right) => left[0]!.localeCompare(right[0]!));
}

/** The shortest path from a function back to itself inside its component, or none. */
function cycleFrom(
  start: string,
  component: ReadonlySet<string>,
  calls: ReadonlyMap<string, readonly Call[]>,
): readonly Call[] | undefined {
  const previous = new Map<string, readonly Call[]>([[start, []]]);
  const queue = [start];
  while (queue.length > 0) {
    const node = queue.shift()!;
    for (const call of calls.get(node) ?? []) {
      const path = [...previous.get(node)!, call];
      if (call.to === start) return path;
      if (!component.has(call.to) || previous.has(call.to)) continue;
      previous.set(call.to, path);
      queue.push(call.to);
    }
  }
  return undefined;
}
