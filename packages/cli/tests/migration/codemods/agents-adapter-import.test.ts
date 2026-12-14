/**
 * Rule `agents-adapter-import`: specifiers naming a per-file agents path the adapter replaced become
 * `relkit/agents/adapter`, and the file's named imports of the adapter are merged, comments kept.
 * `export *` and test mocks of such a path stay, with a finding. Each case also checks that a second
 * run changes nothing.
 */
import { describe, expect, test } from "bun:test";
import { agentsAdapterImportRule } from "../../../src/migration/code-rules/agents-adapter-import.js";
import { codeRules } from "../../../src/migration/code-rules/index.js";
import { testContext } from "./fixture.js";

/** Runs the rule on one file, checks a second run keeps it, and returns the text and findings. */
function run(text: string, path = "src/agents/support.ts") {
  const result = agentsAdapterImportRule.apply({ path, text }, testContext());
  expect(agentsAdapterImportRule.apply({ path, text: result.text }, testContext()).text).toBe(
    result.text,
  );
  return result;
}

/** Runs the rule on one file, checks a second run keeps it, and returns the new text. */
function migrate(text: string, path = "src/agents/support.ts"): string {
  return run(text, path).text;
}

describe("agents-adapter-import", () => {
  test("rewrites one import in place", () => {
    expect(
      migrate('import { observeAgent } from "relkit/agents/agent-telemetry";\nobserveAgent;\n'),
    ).toBe('import { observeAgent } from "relkit/agents/adapter";\nobserveAgent;\n');
  });

  test("merges named imports, keeping value and type imports apart", () => {
    const before = `import { observeAgent } from "relkit/agents/agent-telemetry";
import type { ApprovalRecord } from "relkit/agents/approval";
import { createApproval, observeAgent as observe } from "relkit/agents/approval";
import { defineAgent } from "relkit/agents";
import type { AgentThreadState } from "relkit/agents/state.types";
import { observeAgent } from "relkit/agents/observability";
`;
    expect(migrate(before))
      .toBe(`import { observeAgent, createApproval, observeAgent as observe } from "relkit/agents/adapter";
import type { ApprovalRecord, AgentThreadState } from "relkit/agents/adapter";
import { defineAgent } from "relkit/agents";
`);
  });

  test("merges into an adapter import the file already has", () => {
    expect(
      migrate(
        "import { observeAgent } from \"relkit/agents/adapter\";\nimport { createApproval } from 'relkit/agents/approval';\n",
      ),
    ).toBe('import { observeAgent, createApproval } from "relkit/agents/adapter";\n');
  });

  test("rewrites re-exports, namespace imports, import() calls and import types without merging", () => {
    const before = `import * as approval from "relkit/agents/approval";
export { observeAgent } from "relkit/agents/agent-telemetry";
const selection = await import("relkit/agents/model-selection");
type State = import("relkit/agents/state.types").AgentThreadState;
`;
    expect(migrate(before)).toBe(`import * as approval from "relkit/agents/adapter";
export { observeAgent } from "relkit/agents/adapter";
const selection = await import("relkit/agents/adapter");
type State = import("relkit/agents/adapter").AgentThreadState;
`);
  });

  test("leaves other paths and files without a deprecated path unchanged", () => {
    const text = `import { defineAgent } from "relkit/agents";
import { capture } from "relkit/agents/capture";
import type { AgentClientEvent } from "relkit/agents/client-events";
import { a } from "relkit/agents/adapter";
import { b } from "relkit/agents/adapter";
`;
    expect(migrate(text)).toBe(text);
  });

  test("keeps export * of a deprecated path, which would grow on the adapter, with a finding", () => {
    const text = `export * from "relkit/agents/approval";
export * as approval from "relkit/agents/approval";
export { createApproval } from "relkit/agents/approval";
`;
    const result = run(text);
    expect(result.text).toBe(`export * from "relkit/agents/approval";
export * as approval from "relkit/agents/approval";
export { createApproval } from "relkit/agents/adapter";
`);
    expect(result.findings.map(({ line, rule }) => [line, rule])).toEqual([
      [1, "agents-adapter-import"],
      [2, "agents-adapter-import"],
    ]);
    expect(result.findings[0]!.message).toContain("relkit/agents/adapter exports more names");
  });

  test("keeps test mocks of a deprecated path, with a finding", () => {
    const text = `import { createApproval } from "relkit/agents/approval";
vi.mock("relkit/agents/approval", () => ({ createApproval: vi.fn() }));
vi.doMock("relkit/agents/model-selection");
jest.mock("relkit/agents/state.types");
vi.mock("relkit/agents");
`;
    const result = run(text, "src/agents/support.test.ts");
    expect(result.text).toBe(
      text.replace('"relkit/agents/approval";\n', '"relkit/agents/adapter";\n'),
    );
    expect(
      result.findings.map(({ line, message }) => [line, message.split(" was kept")[0]]),
    ).toEqual([
      [2, 'vi.mock("relkit/agents/approval")'],
      [3, 'vi.doMock("relkit/agents/model-selection")'],
      [4, 'jest.mock("relkit/agents/state.types")'],
    ]);
  });

  test("keeps comments when it merges imports", () => {
    const before = `// The agent's telemetry.
import { observeAgent } from "relkit/agents/agent-telemetry";
// Approvals come next.
import {
  createApproval, // creates one
  // denies one
  denyApproval,
} from "relkit/agents/approval"; // approval API
import { defineAgent } from "relkit/agents";
`;
    expect(migrate(before)).toBe(`// The agent's telemetry.
// Approvals come next.
// approval API
import {
  observeAgent,
  createApproval, // creates one
  // denies one
  denyApproval,
} from "relkit/agents/adapter";
import { defineAgent } from "relkit/agents";
`);
  });

  test("runs after every other rule", () => {
    expect(codeRules.at(-1)).toBe(agentsAdapterImportRule);
  });
});
