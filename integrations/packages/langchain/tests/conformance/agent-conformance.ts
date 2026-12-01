/**
 * LangChain adapter conformance for one runtime: CI runs it with `bun` on the Bun leg and with
 * `node --experimental-strip-types` on each Node leg of `runtime-features`. It imports the built
 * package, so each runtime loads the adapter as an application does, and runs the shared agent
 * conformance suite of `@relkit/testing` with a scripted model. Every case must pass; none may be
 * skipped. `tests/agent-conformance.test.ts` keeps the in-process Vitest run of the same cases.
 */
import { strict as assert } from "node:assert";
import { langchain } from "@relkit/langchain";
import { langchainAgentRuntime } from "@relkit/langchain/runtime";
import { createAgentConformanceHarness } from "@relkit/testing/agents-conformance";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { ScriptedChatModel } from "./scripted-model.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;

const harness = createAgentConformanceHarness({
  adapter: () => langchain(),
  runtime: langchainAgentRuntime,
  scriptedModel: (turns) => new ScriptedChatModel(turns),
});

const report = await runConformance(harness);
assertConformance(report);
assert.deepEqual(
  report.results.map((result) => result.outcome),
  harness.cases.map(() => "pass"),
  "every agent conformance case must pass",
);
const outcomes = report.results.map((result) => `${result.id}=${result.outcome}`);
console.log(`${report.suite}: ${outcomes.join(" ")}`);
console.log(`LangChain agent conformance passed on ${runtime}`);
