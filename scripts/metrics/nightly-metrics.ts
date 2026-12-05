/** Evaluates the nightly runs and the release run the 1.0 criteria name, besides the Bun canary. */
import { CI_HOST, latestTime, missing } from "./metric-support.js";
import { CANARY_TEMPLATES, type MetricInputs, type MetricResult } from "./types.js";

/** Node majors of Tier 1; the canary's Node jobs run the same ones. */
export const CANARY_NODES = ["22", "24"] as const;

/** @param inputs - CI outputs. @returns Templates that build for and answer on both Nodes. */
export function creationNode(inputs: MetricInputs): MetricResult {
  const id = "creation-node" as const;
  const name = "Creation success on Node 22 and Node 24";
  const target = "100% of templates on both, checked nightly";
  const results = inputs.nodeCanary;
  if (results.length === 0)
    return missing(id, name, target, "No creation canary result on Node was found.");
  const failed = results.filter((item) => item.outcome === "failure");
  const passed = CANARY_TEMPLATES.filter((template) =>
    CANARY_NODES.every((node) =>
      results.some(
        (item) => item.template === template && item.node === node && item.outcome === "success",
      ),
    ),
  );
  const failing = failed.map((item) => `${item.template} on Node ${item.node}`).join(", ");
  return {
    id,
    name,
    target,
    status: passed.length === CANARY_TEMPLATES.length && failed.length === 0 ? "met" : "not-met",
    value: `${passed.length} of ${CANARY_TEMPLATES.length} templates`,
    numeric: Math.round((passed.length / CANARY_TEMPLATES.length) * 100),
    detail: `create-relkit@latest, built for and served on Node${failing === "" ? "" : `; failing: ${failing}`}.`,
    host: CI_HOST,
    measuredAt: latestTime(results),
  };
}

/** @param inputs - CI outputs. @returns The latest nightly run of every Core feature's tests. */
export function coreNightly(inputs: MetricInputs): MetricResult {
  const id = "core-nightly" as const;
  const name = "Core features' tests on every Tier 1 runtime";
  const target = "The latest nightly run passes";
  const run = inputs.coreNightly;
  if (run === undefined)
    return missing(id, name, target, "No completed nightly Core run on main was found.");
  const passed = run.outcome === "success";
  return {
    id,
    name,
    target,
    status: passed ? "met" : "not-met",
    value: passed ? "passed" : "failed",
    numeric: passed ? 1 : 0,
    detail: `[Nightly run](${run.url}) at commit \`${run.commit.slice(0, 12)}\` (${run.outcome}).`,
    host: CI_HOST,
    measuredAt: run.createdAt,
  };
}

/** @param inputs - CI outputs. @returns The release-readiness run of the image test. */
export function imageTest(inputs: MetricInputs): MetricResult {
  const id = "image-test" as const;
  const name = "Image of a generated app on Postgres, on Bun and Node";
  const target = "Jobs, events and schedules run";
  const run = inputs.imageTest;
  if (run === undefined)
    return missing(id, name, target, "No release-readiness result of the image test was found.");
  const both = run.managers.includes("bun") && run.managers.some((item) => item !== "bun");
  const passed = run.outcome === "success" && both;
  return {
    id,
    name,
    target,
    status: passed ? "met" : "not-met",
    value: passed ? "passed" : "failed",
    numeric: passed ? 1 : 0,
    detail: `Images built with ${run.managers.join(", ")} (${run.outcome}).`,
    host: CI_HOST,
    measuredAt: run.createdAt,
  };
}
