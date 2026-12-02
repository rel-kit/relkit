/** Renders the tables of the metrics, versioning and benchmarks pages from the reports CI and the reference machine produced, or the checked-in ones. */
import { resolve } from "node:path";
import {
  criteriaSnippet,
  devLoopBenchmarksSnippet,
  metricsReportPath,
  metricsSnippet,
  readMetricsReport,
} from "../../../scripts/metrics/render.js";

/**
 * Renders the metrics table.
 * @param docsRoot - `apps/docs`.
 * @returns MDX for `_snippets/generated/metrics.mdx`.
 */
export function metricsPage(docsRoot: string): string {
  return metricsSnippet(resolve(docsRoot, "data/metrics.json"));
}

/**
 * Renders the status of the 1.0 criteria from the same report as the metrics table.
 * @param docsRoot - `apps/docs`.
 * @returns MDX for `_snippets/generated/criteria.mdx`.
 */
export function criteriaPage(docsRoot: string): string {
  const { path } = metricsReportPath(resolve(docsRoot, "data/metrics.json"));
  return criteriaSnippet(resolve(docsRoot, "../.."), readMetricsReport(path));
}

/**
 * Renders both hosts' benchmark tables.
 * @param docsRoot - `apps/docs`.
 * @returns MDX for `_snippets/generated/dev-loop-benchmarks.mdx`.
 */
export function devLoopBenchmarks(docsRoot: string): string {
  return devLoopBenchmarksSnippet(resolve(docsRoot, "../.."));
}
