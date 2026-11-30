/**
 * AI SDK adapter conformance for one runtime: CI runs it with `bun` on the Bun leg and with
 * `node --experimental-strip-types` on each Node leg of `runtime-features`. It imports the built
 * package, so each runtime loads the adapter as an application does, and runs the shared agent
 * conformance suite of `@relkit/testing` with the AI SDK's mock model. Every case must pass; none
 * may be skipped. `tests/agent-conformance.test.ts` keeps the in-process Vitest run of the cases.
 */
import { strict as assert } from "node:assert";
import { aiSdk } from "@relkit/ai-sdk";
import { aiSdkAgentRuntime } from "@relkit/ai-sdk/runtime";
import { createAgentConformanceHarness } from "@relkit/testing/agents-conformance";
import { assertConformance, runConformance } from "@relkit/testing/conformance";
import { MockLanguageModelV4 } from "ai/test";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

const harness = createAgentConformanceHarness({
  adapter: () => aiSdk(),
  runtime: aiSdkAgentRuntime,
  scriptedModel: (turns) =>
    new MockLanguageModelV4({
      doGenerate: turns.map((turn) => ({
        content: [
          ...(turn.text === undefined ? [] : [{ type: "text" as const, text: turn.text }]),
          ...(turn.toolCalls ?? []).map((call) => ({
            type: "tool-call" as const,
            toolCallId: call.id,
            toolName: call.name,
            input: JSON.stringify(call.input),
          })),
        ],
        finishReason: { unified: "tool-calls" as const, raw: undefined },
        usage,
        warnings: [],
      })),
    }),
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
console.log(`AI SDK agent conformance passed on ${runtime}`);
