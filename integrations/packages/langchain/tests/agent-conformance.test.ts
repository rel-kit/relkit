/** Runs the shared agent adapter conformance suite against the LangChain adapter. */
import { createAgentConformanceHarness } from "@relkit/testing/agents-conformance";
import { runConformance } from "@relkit/testing/conformance";
import { ScriptedChatModel } from "./conformance/scripted-model.js";
import { describe, expect, test } from "vitest";
import { langchain } from "../src/adapter.js";
import { langchainAgentRuntime } from "../src/adapter-runtime.js";

const harness = createAgentConformanceHarness({
  adapter: () => langchain(),
  runtime: langchainAgentRuntime,
  scriptedModel: (turns) => new ScriptedChatModel(turns),
});

describe("LangChain adapter conformance", () => {
  for (const item of harness.cases) test(item.description, () => harness.run(item.id));
  test("runConformance reports every case as passed", async () => {
    const report = await runConformance(harness);
    expect(report.results.map((result) => result.outcome)).toEqual(harness.cases.map(() => "pass"));
  });
});
