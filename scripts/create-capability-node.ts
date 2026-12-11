/**
 * Turns the functional Node creation runs into capability entries. Each run of
 * `node-creation-smoke-run.ts --functional` wrote `<template>/node-<major>.json`; a run whose
 * report is missing, unreadable, failed, or ran another release, Node major or template bytes is
 * left out with a reason, so a Node run never fails the release. An entry lists the steps that
 * passed, never one that did not run.
 *
 *   bun scripts/create-capability-node.ts digests --out <file>
 *
 * `digests` writes each template's digest beside the packed candidate, so a run on a machine
 * without the checkout reports the template bytes it created from.
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { CREATE_TEMPLATES, type CreateNodeCapabilityEvidence } from "create-relkit";
import type { NodeCreationReport } from "./node-creation-functional.js";
import type {
  AcceptedNodeRun,
  NodeAssembly,
  OmittedNodeRun,
} from "./create-capability-node-summary.js";
import { templateDigest } from "./release-create-evidence.js";

/** Node major versions the readiness rehearsal runs creation on. */
export const NODE_MAJORS = ["22", "24"] as const;

/**
 * Builds the Node entries of every run that matches the versioned candidate.
 * @param root - Repository root holding the versioned templates.
 * @param results - Directory with one `<template>/node-<major>.json` per run.
 * @param release - The release being versioned.
 * @returns Entries in template, then Node major order; never rejects for a run's report.
 */
export async function assembleNodeCapabilities(
  root: string,
  results: string,
  release: string,
): Promise<NodeAssembly> {
  const accepted: AcceptedNodeRun[] = [];
  const omitted: OmittedNodeRun[] = [];
  for (const template of CREATE_TEMPLATES)
    for (const node of NODE_MAJORS) {
      const smokeEvidence = `create-capabilities/${release}/node-${node}/${template}.json`;
      const outcome = await readRun(join(results, template, `node-${node}.json`));
      if (typeof outcome === "string") {
        omitted.push({ template, node, reason: outcome });
        continue;
      }
      const digest = await templateDigest(join(root, "templates/default/v1", template));
      const reason = mismatch(outcome.report, { template, node, release, digest });
      if (reason !== undefined) {
        omitted.push({ template, node, reason });
        continue;
      }
      const entry: CreateNodeCapabilityEvidence = {
        template,
        examples: true,
        identity: {
          release,
          node: outcome.report.node,
          template: `default/v1/${template}`,
          packageManager: outcome.report.manager,
        },
        templateDigest: digest,
        steps: outcome.report.steps
          .filter((step) => step.outcome === "passed")
          .map((step) => step.name),
        smokeEvidence,
      };
      accepted.push({ entry, report: outcome.bytes });
    }
  return { entries: accepted.map((item) => item.entry), accepted, omitted };
}

/**
 * Reads one run's report.
 * @param path - Report file.
 * @returns The report and its bytes, or why it cannot be used.
 */
async function readRun(
  path: string,
): Promise<{ readonly report: NodeCreationReport; readonly bytes: string } | string> {
  const bytes = await readFile(path, "utf8").catch(() => undefined);
  if (bytes === undefined) return "not run: no report";
  try {
    const report = JSON.parse(bytes) as NodeCreationReport;
    if (report.protocol !== "relkit.node-creation-result" || !Array.isArray(report.steps))
      return "unreadable report: not a Node creation result";
    return { report, bytes };
  } catch (cause) {
    return `unreadable report: ${cause instanceof Error ? cause.message : String(cause)}`;
  }
}

/**
 * Compares a run with the candidate being versioned.
 * @param report - What the run recorded.
 * @param expected - Template, Node major, release and local template digest.
 * @returns Why the run does not count, or `undefined` when it does.
 */
function mismatch(
  report: NodeCreationReport,
  expected: { template: string; node: string; release: string; digest: string },
): string | undefined {
  if (report.template !== expected.template)
    return `ran another template: ${report.template} is not ${expected.template}`;
  if (report.node.replace(/^v/u, "").split(".", 1)[0] !== expected.node)
    return `ran another Node version: ${report.node} is not Node ${expected.node}`;
  if (report.release !== expected.release)
    return `ran another release: ${report.release} is not ${expected.release}`;
  if (report.templateDigest !== expected.digest)
    return `created from other template bytes: digest ${report.templateDigest ?? "missing"} is not ${expected.digest}`;
  const failed = report.steps.find((step) => step.outcome === "failed");
  if (!report.passed || failed !== undefined)
    return `a step failed: ${failed?.name ?? "the run did not pass"}`;
  return undefined;
}

async function main(): Promise<void> {
  const root = resolve(import.meta.dir, "..");
  const out = process.argv[process.argv.indexOf("--out") + 1];
  if (process.argv[2] !== "digests" || !process.argv.includes("--out") || out === undefined)
    throw new Error("Usage: create-capability-node.ts digests --out <file>");
  const digests: Record<string, string> = {};
  for (const template of CREATE_TEMPLATES)
    digests[template] = await templateDigest(join(root, "templates/default/v1", template));
  await writeFile(resolve(out), `${JSON.stringify(digests, null, 2)}\n`);
}

if (import.meta.main) await main();
