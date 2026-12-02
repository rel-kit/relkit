/** Turns the compiler's errors in probe files into the diagnostics they stand for. */
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import type { Diagnostic } from "relkit/diagnostics";
import type { CompilerOutputDiagnostic, CompilerRun } from "../typescript-compiler.types.js";
import type { CheckProbePlan } from "./probe.types.js";

/** One compiler run split into RelKit's diagnostics and the compiler's own. */
export interface ProbeResults {
  readonly diagnostics: readonly Diagnostic[];
  readonly run: CompilerRun;
  /** True when the run reported errors without a place in the project's files. */
  readonly unlocated: boolean;
}

/**
 * Reads one compiler run.
 * @param plan - Plan whose configuration the compiler checked.
 * @param run - Its outcome.
 * @param projectRoot - Working directory of the run.
 * @returns RelKit's diagnostics, and the run without the errors of the probe files.
 */
export function readProbeResults(
  plan: CheckProbePlan,
  run: CompilerRun,
  projectRoot: string,
): ProbeResults {
  if (run.kind !== "checked") return { diagnostics: plan.diagnostics, run, unlocated: false };
  const directories = plan.directory === undefined ? [] : spellings(plan.directory);
  const indexes = new Map(
    plan.probes.map(({ file, line, column }, index) => [
      `${file.slice(file.lastIndexOf("/"))}:${line}:${column ?? ""}`,
      index,
    ]),
  );
  const failed = new Map<number, Verdict>();
  let unlocated = false;
  const own = run.diagnostics.filter((diagnostic) => {
    const { location } = diagnostic;
    const file =
      location === undefined
        ? undefined
        : resolve(projectRoot, location.file).replaceAll("\\", "/");
    if (location === undefined || file === undefined) {
      unlocated = true;
      return true;
    }
    if (!directories.some((directory) => file.startsWith(`${directory}/`))) return true;
    const name = file.slice(file.lastIndexOf("/"));
    if (name.endsWith(".json")) unlocated = true;
    const index =
      indexes.get(`${name}:${location.line}:`) ??
      indexes.get(`${name}:${location.line}:${location.column}`);
    const detail = index === undefined ? undefined : verdict(diagnostic);
    if (index !== undefined && detail !== undefined) failed.set(index, detail);
    return false;
  });
  return {
    diagnostics: report(plan, failed),
    run: { kind: "checked", diagnostics: own },
    unlocated,
  };
}

/** Builds the diagnostics of the failed probes. */
function report(plan: CheckProbePlan, failed: ReadonlyMap<number, Verdict>): readonly Diagnostic[] {
  return [
    ...plan.diagnostics,
    ...plan.pathInputs.flatMap(({ parameters, diagnostic }) => {
      const missing = parameters.filter(({ probe }) => failed.has(probe));
      return missing.length === 0
        ? []
        : [detailed(diagnostic, missing.map(({ name }) => `"${name}"`).join(", "))];
    }),
    ...plan.handlers.flatMap(({ parts, diagnostic }) => {
      const verdicts = parts.flatMap((part) => failed.get(part) ?? []);
      // An untyped part makes the whole result untyped, which no rule judges.
      return verdicts.length === 0 || verdicts.some(({ absorbed }) => absorbed === true)
        ? []
        : [diagnostic];
    }),
    ...plan.findings.flatMap(({ probe, unless, diagnostic, fallback }) =>
      !failed.has(probe) || unless.some((other) => failed.has(other))
        ? []
        : [detailed(diagnostic, failed.get(probe)?.text ?? fallback)],
    ),
  ];
}

const detailed = (diagnostic: Diagnostic, detail: string): Diagnostic =>
  Object.freeze({ ...diagnostic, message: diagnostic.message.replace("{}", () => detail) });

/** What a rejected probe printed. */
interface Verdict {
  readonly text?: string;
  /** The probed value was `any` or `unknown`. */
  readonly absorbed?: boolean;
}

/** Reads the verdict literal a rejected probe printed. */
function verdict({ message }: CompilerOutputDiagnostic): Verdict | undefined {
  if (message.includes('"relkit:absorbed"')) return { absorbed: true };
  if (/"relkit:rejected"/u.test(message)) return {};
  const literal = /"relkit:detail:(?:[^"\\]|\\.)*"/u.exec(message)?.[0];
  if (literal === undefined) return message.includes('"relkit:detail:') ? {} : undefined;
  return { text: (JSON.parse(literal) as string).slice("relkit:detail:".length) };
}

/** The directory as named and as the compiler may print it behind symbolic links. */
function spellings(directory: string): readonly string[] {
  const names = [directory];
  try {
    names.push(realpathSync(directory));
  } catch {
    // Removed already; the compiler printed the name it was given.
  }
  return names.map((name) => name.replaceAll("\\", "/"));
}
