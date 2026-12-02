/** Evaluates the metrics that come from the agent evaluations and GitHub. */
import { missing, TARGETS } from "./metric-support.js";
import type { MetricInputs, MetricResult } from "./types.js";

export function agentEvalMetric(inputs: MetricInputs): MetricResult {
  const name = "Agent eval pass rate (check and tests, first attempt)";
  const target = "Published every release";
  const summary = inputs.agentEvals;
  if (summary === undefined)
    return missing("agent-eval-pass-rate", name, target, "No agent evaluation summary was found.");
  return {
    id: "agent-eval-pass-rate",
    name,
    target,
    status: "met",
    value: `${summary.passRate}% (${summary.passed} of ${summary.runs} runs)`,
    numeric: summary.passRate,
    detail: "Graded runs under tests/agent-evals/results.",
  };
}

export function contributionsMetric(inputs: MetricInputs): MetricResult {
  const name = "Issues and PRs from outside contributors per month";
  const target = `${TARGETS.contributionsPerMonth} or more after launch`;
  const result = inputs.contributions;
  if (result === undefined)
    return missing("outside-contributions", name, target, "The contributions count did not run.");
  return {
    id: "outside-contributions",
    name,
    target,
    status: result.count >= TARGETS.contributionsPerMonth ? "met" : "not-met",
    value: `${result.count} in ${result.windowDays} days`,
    numeric: result.count,
    detail: `Opened since ${result.since.slice(0, 10)} by people outside the organization; the target applies after launch.`,
  };
}
