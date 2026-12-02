/** Renders the 1.0 criteria's status on the versioning page from the same report as the metrics page. */
import { resolve } from "node:path";
import { criteriaSnippet } from "../../../scripts/metrics/criteria.js";
import { metricsReportPath, readMetricsReport } from "../../../scripts/metrics/render.js";

/**
 * Renders the block.
 * @param docsRoot - `apps/docs`.
 * @returns MDX for `_snippets/generated/criteria.mdx`.
 */
export function criteriaPage(docsRoot: string): string {
  const { path } = metricsReportPath(resolve(docsRoot, "data/metrics.json"));
  return criteriaSnippet(resolve(docsRoot, "../.."), readMetricsReport(path));
}
