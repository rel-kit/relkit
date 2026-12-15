/**
 * Reads the development-loop reports the versioning, benchmarks and metrics pages show: the
 * reference machine's, committed at each release, and the GitHub runner's, which is the report of
 * the CI run when release readiness names it in `RELKIT_DEV_LOOP_REPORT` and otherwise the
 * committed one; and the commerce example's start and build row, measured on the reference
 * machine outside the container.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import type { CommerceReport } from "../dev-loop-benchmark/benchmark.types.js";
import type { ContainerReport } from "../dev-loop-benchmark/container.types.js";

/** Reference machine's report, relative to the repository root. */
export const REFERENCE_REPORT = "apps/docs/data/dev-loop-reference.json";
/** GitHub runner's report, relative to the repository root. */
export const RUNNER_REPORT = "apps/docs/data/dev-loop-runner.json";
/** The commerce example's row, relative to the repository root. */
export const COMMERCE_REPORT = "apps/docs/data/dev-loop-commerce.json";

/** Both hosts' reports; a missing file is undefined. */
export interface DevLoopReports {
  readonly reference: ContainerReport | undefined;
  readonly runner: ContainerReport | undefined;
  /** Where the runner's report came from. */
  readonly runnerSource: "ci" | "committed";
  /** The commerce example's start and build row; absent before it was first measured. */
  readonly commerce?: CommerceReport | undefined;
}

/**
 * Reads a report file.
 * @param path - Absolute path.
 * @returns The report, or undefined when the file does not exist.
 */
function readReport(path: string): ContainerReport | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as ContainerReport) : undefined;
}

/**
 * Reads the reference machine's committed report.
 * @param root - Repository root.
 * @returns The report, or undefined when none is committed.
 */
export function readReference(root: string): ContainerReport | undefined {
  return readReport(resolve(root, REFERENCE_REPORT));
}

/**
 * Reads both reports. The CI report is read only from inside the repository (release readiness
 * writes it under the workspace), so the variable cannot name a file elsewhere.
 * @param root - Repository root.
 * @param environment - Process environment.
 * @returns Reference machine's and GitHub runner's reports, and the commerce row.
 */
export function readDevLoopReports(
  root: string,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): DevLoopReports {
  const value = environment.RELKIT_DEV_LOOP_REPORT;
  const ci = value === undefined || value === "" ? undefined : resolve(root, value);
  const useCi = ci !== undefined && ci.startsWith(resolve(root) + sep) && existsSync(ci);
  return {
    reference: readReference(root),
    runner: readReport(useCi ? ci : resolve(root, RUNNER_REPORT)),
    runnerSource: useCi ? "ci" : "committed",
    commerce: existsSync(resolve(root, COMMERCE_REPORT))
      ? (JSON.parse(readFileSync(resolve(root, COMMERCE_REPORT), "utf8")) as CommerceReport)
      : undefined,
  };
}
