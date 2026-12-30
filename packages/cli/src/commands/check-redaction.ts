/** Takes secrets and machine paths out of findings before they are written to `diagnostics.json`. */
import { realpathSync } from "node:fs";
import { sep } from "node:path";
import type { Diagnostic } from "relkit/diagnostics";
import { redactText, type Failure } from "relkit/diagnostics/failure";

/** The parts of a finding that may quote a value of the application. */
const TEXTS = ["message", "found", "expected"] as const;

const TYPE_ERROR = /^TS\d+$/u;

/** A string written as a type. */
const LITERAL = /"(?:[^"\\\n]|\\.)*"/gu;

/**
 * Masks the secrets in findings and takes the project's path out of their causes.
 * @param diagnostics - Findings of a check.
 * @param projectRoot - Absolute project root.
 * @returns The same list when nothing had to change.
 */
export function portableDiagnostics(
  diagnostics: readonly Diagnostic[],
  projectRoot: string,
): readonly Diagnostic[] {
  const portable = diagnostics.map((diagnostic) => portableDiagnostic(diagnostic, projectRoot));

  return portable.some((diagnostic, index) => diagnostic !== diagnostics[index])
    ? portable
    : diagnostics;
}

/**
 * Takes the project's path, which differs on every machine, out of every text of a record.
 * @param failure - The record of a native error, or one with the output of a tool.
 * @param projectRoot - Absolute project root.
 * @returns The record with paths relative to the project, and `<project>` for the project itself.
 */
export function portableRecord(failure: Failure, projectRoot: string): Failure {
  const roots = [realRoot(projectRoot), projectRoot];
  // A record is plain data, so every text in it can be reached this way.
  return JSON.parse(JSON.stringify(failure), (_key, value: unknown) =>
    typeof value === "string"
      ? roots.reduce(
          (text, root) => text.replaceAll(`${root}${sep}`, "").replaceAll(root, "<project>"),
          value,
        )
      : value,
  ) as Failure;
}

function portableDiagnostic(diagnostic: Diagnostic, projectRoot: string): Diagnostic {
  // TypeScript names types: masking `password: string` would hide the error, so only a string
  // written as a type is masked.
  const mask = TYPE_ERROR.test(diagnostic.code)
    ? (text: string) => text.replace(LITERAL, (literal) => redactText(literal))
    : (text: string) => redactText(text);
  const changed = TEXTS.flatMap((name) => {
    const text = diagnostic[name];
    const masked = text === undefined ? undefined : mask(text);

    return masked === text ? [] : [[name, masked] as const];
  });
  const { causes } = diagnostic;
  if (changed.length === 0 && causes === undefined) {
    return diagnostic;
  }

  return {
    ...diagnostic,
    ...Object.fromEntries(changed),
    ...(causes === undefined
      ? {}
      : { causes: causes.map((cause) => portableRecord(cause, projectRoot)) }),
  };
}

/** A process prints the real path of a project that was opened through a link. */
function realRoot(projectRoot: string): string {
  try {
    return realpathSync(projectRoot);
  } catch {
    return projectRoot;
  }
}
