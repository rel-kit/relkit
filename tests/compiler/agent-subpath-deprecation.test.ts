/**
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS` (design D20): `relkit check` reads, from syntax, every module
 * specifier of an application file that names a per-file agents path the adapter replaced, and
 * reports each once at the level of `check.deprecated`. The paths keep working.
 */
import { describe, expect, test } from "bun:test";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { agentSubpathFindings } from "../../packages/cli/src/compiler/check-probes/agent-subpath-deprecation.ts";

const root = "/workspace/app";

/** The findings of one file, as `line code`. */
function findings(text: string) {
  const source = ts.createSourceFile(
    `${root}/src/agents/support.ts`,
    text,
    ts.ScriptTarget.Latest,
    true,
  );
  return agentSubpathFindings({ source, imports: new Map<string, string>() }, root);
}

describe("RELKIT_DEPRECATED_AGENT_SUBPATHS", () => {
  test("imports, re-exports, import() calls and import types warn once each", () => {
    const found = findings(`import { observeAgent } from "relkit/agents/agent-telemetry";
import type { ApprovalRecord } from "relkit/agents/approval";
export { createApproval } from "relkit/agents/approval";
const selection = await import("relkit/agents/model-selection");
type State = import("relkit/agents/state.types").AgentThreadState;`);
    expect(found.map(({ line, code }) => `${line} ${code}`)).toEqual(
      [1, 2, 3, 4, 5].map((line) => `${line} RELKIT_DEPRECATED_AGENT_SUBPATHS`),
    );
    for (const finding of found) {
      expect(finding.severity).toBe("warning");
      expect(finding.message).toContain(
        "Import each name from relkit/agents when it exports it, else from relkit/agents/adapter.",
      );
      expect(finding.suggestion).toContain("rule agents-adapter-import");
      expect(finding.suggestion).toContain("guides/upgrade/relkit-1-3#agents-adapter-import");
    }
    expect(found[0]!.message).toStartWith("relkit/agents/agent-telemetry is deprecated.");
  });

  test("the adapter, relkit/agents and paths it does not replace are not reported", () => {
    expect(
      findings(`import { defineAgent } from "relkit/agents";
import { observeAgent } from "relkit/agents/adapter";
import type { AgentClientEvent } from "relkit/agents/client-events";
import { capture } from "relkit/agents/capture";
import { runtime } from "./relkit/agents/approval";`),
    ).toEqual([]);
  });
});
