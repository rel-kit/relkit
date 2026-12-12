/**
 * The Node part of the creation table's assembly and its evidence summary lines, without loading
 * `create-relkit`, so the evidence bundle can render them on a runner that has not built it.
 */
import type { CreateNodeCapabilityEvidence } from "create-relkit";
import type { NodeCreationReport } from "./node-creation-functional.js";

/** One accepted Node run: its entry and the report bytes it records. */
export interface AcceptedNodeRun {
  readonly entry: CreateNodeCapabilityEvidence;
  readonly report: string;
}

/** A template and Node major left out of the table, and why. */
export interface OmittedNodeRun {
  readonly template: string;
  readonly node: string;
  readonly reason: string;
}

/** The Node entries, the reports behind them, and the runs left out. */
export interface NodeAssembly {
  readonly entries: readonly CreateNodeCapabilityEvidence[];
  readonly accepted: readonly AcceptedNodeRun[];
  readonly omitted: readonly OmittedNodeRun[];
}

/** Empty Node assembly, for a run that measured nothing on Node. */
export const NO_NODE_RUNS: NodeAssembly = { entries: [], accepted: [], omitted: [] };

/**
 * Lines of the evidence summary for the Node runs.
 * @param node - The Node assembly.
 * @returns Markdown lines, ending with a blank line; none when nothing ran on Node.
 */
export function nodeSummary(node: NodeAssembly): string[] {
  if (node.accepted.length === 0 && node.omitted.length === 0) return [];
  const lines = [
    "A template is tested on Node when a project created from it with npm, on that Node major version and with no Bun installed, passed every step below: create and install, tests, `check`, `typecheck`, the Node build, and `start` until the liveness check answered, which does not need the template's Redis or Postgres. A step listed as not run is not part of the claim.",
    "",
  ];
  if (node.accepted.length > 0)
    lines.push(
      "| Template | Node | Steps passed | Not run |",
      "| -------- | ---- | ------------ | ------- |",
      ...node.accepted.map((item) => {
        const report = JSON.parse(item.report) as NodeCreationReport;
        const skipped = report.steps.filter((step) => step.outcome === "not run");
        return `| \`${item.entry.template}\` | ${report.node} | ${item.entry.steps.join(", ")} | ${skipped.map((step) => `${step.name} (${step.reason ?? "not run"})`).join(", ") || "none"} |`;
      }),
      "",
    );
  if (node.omitted.length > 0)
    lines.push(
      "Not tested on Node for this release, so creating them on that Node version prints `RELKIT_CREATE_UNTESTED`:",
      "",
      ...node.omitted.map((item) => `- \`${item.template}\` on Node ${item.node}: ${item.reason}`),
      "",
    );
  return lines;
}
