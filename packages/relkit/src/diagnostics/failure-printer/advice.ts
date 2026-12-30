/** Chooses the one fix and the one docs page a failure prints. */

import type { Failure } from "../failure/index.js";
import type { Advice, Catalog } from "./failure-printer.types.js";

/** The command that failed and the catalog to look codes up in, when the caller has them. */
export interface AdviceContext {
  readonly command?: string;
  readonly catalog?: Catalog;
}

/** One innermost failure with the advice to print under it. */
export interface Shown {
  readonly failure: Failure;
  readonly advice: Advice;
}

/**
 * Lists the innermost failures of a record. Each takes its own advice, or that of the nearest
 * failure around it when its own does not apply to the command.
 * @param failure - The outermost failure.
 * @param context - The command that failed and the code catalog.
 * @returns The failure itself when it wraps nothing.
 */
export function shownFailures(failure: Failure, context: AdviceContext): readonly Shown[] {
  return innermost(failure, context, { advice: {} });
}

/**
 * Keeps an advice only under the last of the neighbours that share it, so it prints once.
 * @param shown - The failures in print order.
 * @returns The same failures.
 */
export function adviceOnce(shown: readonly Shown[]): readonly Shown[] {
  return shown.map((each, index) => {
    const next = shown[index + 1];

    return next !== undefined && hasStep(each.advice) && sameAdvice(each.advice, next.advice)
      ? { failure: each.failure, advice: {} }
      : each;
  });
}

/**
 * Chooses the advice of one failure, without looking at its causes.
 * @param failure - The failure.
 * @param context - The command that failed and the code catalog.
 * @returns The fix that works here and the docs page.
 */
export function ownAdvice(failure: Failure, { command, catalog }: AdviceContext): Advice {
  const entry = catalog?.(failure.code);
  const docs = failure.docs ?? entry?.docs;
  const page = docs === undefined ? {} : { docs };

  if (failure.suggestion !== undefined) {
    return { ...page, suggestion: failure.suggestion };
  } else if (failure.fix !== undefined && appliesTo(failure.fix.commands, command)) {
    const { text, command: run, note } = failure.fix;

    return {
      ...page,
      fix: text,
      ...(run === undefined ? {} : { command: run }),
      ...(note === undefined ? {} : { note }),
    };
  } else if (entry !== undefined && appliesTo(entry.commands, command)) {
    return { ...page, fix: entry.fix };
  } else {
    return page;
  }
}

/** The wrapper of a failure, with the advice that applies when the failure has none. */
interface Around {
  readonly code?: string;
  readonly advice: Advice;
}

function innermost(failure: Failure, context: AdviceContext, around: Around): readonly Shown[] {
  const { code, causes = [] } = failure;
  // A cause that took its wrapper's code says nothing new with it, so the wrapper's advice stands.
  const { catalog, ...uncatalogued } = context;
  const own = ownAdvice(
    failure,
    code === around.code || catalog === undefined ? uncatalogued : context,
  );
  const advice = hasStep(own) || !hasStep(around.advice) ? own : around.advice;

  return causes.length === 0
    ? [{ failure, advice }]
    : causes.flatMap((cause) => innermost(cause, context, { code, advice }));
}

function sameAdvice(one: Advice, other: Advice): boolean {
  return (["suggestion", "fix", "command", "note", "docs"] as const).every(
    (field) => one[field] === other[field],
  );
}

function hasStep({ fix, suggestion }: Advice): boolean {
  return fix !== undefined || suggestion !== undefined;
}

/** A failure outside a known command takes every fix: nothing says it does not work there. */
function appliesTo(commands: readonly string[] | undefined, command: string | undefined): boolean {
  return commands === undefined || command === undefined || commands.includes(command);
}
