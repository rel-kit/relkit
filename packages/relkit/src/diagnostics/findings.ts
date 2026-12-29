/** Groups, shortens and counts what TypeScript and the bundler found, for a terminal. */

import { Array } from "effect";
import type { Diagnostic } from "./diagnostic.types.js";

/** A quoted type longer than this wraps over several lines and hides what is wrong with it. */
const LONGEST_TYPE = 60;

/** Findings that print together. */
export type FindingGroup = Array.NonEmptyReadonlyArray<Diagnostic>;

/** The tools whose findings are passed through, by the word that counts them. */
type Tool = "type" | "bundler";

/**
 * Puts findings of one tool on one line of code together.
 * @param diagnostics - Findings in source order.
 * @returns The groups, in the same order; any other diagnostic is a group of its own.
 */
export function groupFindings(diagnostics: readonly Diagnostic[]): readonly FindingGroup[] {
  // A finding of RelKit between two of a tool on the same line must not split them.
  const groups = Array.groupBy(
    Array.map(diagnostics, (diagnostic, index) => ({ diagnostic, index })),
    ({ diagnostic, index }) => lineOf(diagnostic) ?? `finding ${index}`,
  );

  return Object.values(groups).map(Array.map(({ diagnostic }) => diagnostic));
}

/**
 * Says how many findings a group holds.
 * @param group - Findings of one line.
 * @returns The headline, such as `3 type errors in src/a.ts`.
 */
export function groupHeadline(group: FindingGroup): string {
  const [first] = group;

  return `${counted(group.length, `${toolOf(first) ?? ""} error`)} in ${first.file}`;
}

/**
 * Cuts the long types a TypeScript message quotes.
 * @param diagnostic - A diagnostic of any source.
 * @returns The diagnostic; only a type error changes.
 */
export function withShortTypes(diagnostic: Diagnostic): Diagnostic {
  return toolOf(diagnostic) === "type"
    ? { ...diagnostic, message: shortTypes(diagnostic.message) }
    : diagnostic;
}

/**
 * Counts the errors of TypeScript and the bundler and the files they are in.
 * @param diagnostics - Everything that was found.
 * @returns A line such as `3 type errors in 1 file.`, or none without such errors.
 */
export function findingCount(diagnostics: readonly Diagnostic[]): string | undefined {
  const counts = Array.flatMap(["type", "bundler"] as const, (tool) => {
    const errors = diagnostics.filter(
      (diagnostic) => diagnostic.severity === "error" && toolOf(diagnostic) === tool,
    );
    const files = new Set(errors.flatMap(({ file }) => file ?? []));
    const place = files.size === 0 ? "" : ` in ${counted(files.size, "file")}`;

    return errors.length === 0 ? [] : [`${counted(errors.length, `${tool} error`)}${place}.`];
  });

  return counts.length === 0 ? undefined : counts.join(" ");
}

/** A located build failure is one the bundler reported; RelKit's own have no position. */
function toolOf({ code, file }: Diagnostic): Tool | undefined {
  if (/^TS\d+$/u.test(code)) {
    return "type";
  } else if (code === "RELKIT_BUILD_FAILED" && file !== undefined) {
    return "bundler";
  } else {
    return undefined;
  }
}

/** Names the line a tool's finding is grouped by; every other finding stands alone. */
function lineOf(diagnostic: Diagnostic): string | undefined {
  const { file, line, severity } = diagnostic;
  const tool = toolOf(diagnostic);

  return tool === undefined || file === undefined
    ? undefined
    : `${tool} ${severity} ${file}:${line}`;
}

function shortTypes(message: string): string {
  return message.replace(/'([^'\n]*)'/gu, (quoted, type: string) =>
    // A long quote without a space is a path or a name, which is what the reader needs.
    type.length <= LONGEST_TYPE || !type.includes(" ")
      ? quoted
      : `'${type.slice(0, LONGEST_TYPE - 1).trimEnd()}…'`,
  );
}

function counted(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
