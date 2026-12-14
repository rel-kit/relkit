/**
 * `RELKIT_DEPRECATED_AGENT_MODEL` (design D24): `relkit check` reads an agent's string `model`
 * without `connection` from syntax and reports it once at the level of `check.deprecated`, naming
 * the `connection` form. An agent that names `connection`, or whose model is an object, is not
 * reported.
 */
import { expect, test } from "bun:test";
import ts from "../../packages/cli/src/typescript-parser.ts";
import { agentModelFindings } from "../../packages/cli/src/compiler/check-probes/agent-model-deprecation.ts";
import { checkRuleOf } from "../../packages/cli/src/compiler/check-levels.ts";

const root = "/workspace/app";

function findings(text: string) {
  const file = `${root}/src/services/orders/agents/support.agent.ts`;
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  return agentModelFindings({ source, imports: new Map<string, string>() }, root);
}

test("a string model without connection warns once, naming connection", () => {
  const found = findings(`import { defineAgent } from "relkit/agents";
export const support = defineAgent({ runtime: langchain(), model: "default", ...rest });
export const fast = defineAgent({
  runtime: aiSdk(),
  model: "smart:gpt-5-mini",
  ...rest,
});`);
  expect(found.map(({ code, line }) => `${line} ${code}`)).toEqual([
    "2 RELKIT_DEPRECATED_AGENT_MODEL",
    "5 RELKIT_DEPRECATED_AGENT_MODEL",
  ]);
  expect(found[0]!.message).toContain('connection: "default"');
  expect(found[1]!.message).toContain('connection: "smart", model: "gpt-5-mini"');
  expect(found[1]!.severity).toBe("warning");
  expect(found[1]!.suggestion).toContain("guides/upgrade/relkit-1-3#agent-connection");
  expect(checkRuleOf("RELKIT_DEPRECATED_AGENT_MODEL")).toBe("deprecated");
});

test("connection, a model object and other modules are not reported", () => {
  expect(
    findings(`import { defineAgent } from "relkit";
import { defineAgent as other } from "./local.js";
defineAgent({ runtime: aiSdk(), connection: "smart", model: "gpt-5-mini", ...rest });
defineAgent({ runtime: langchain({ model: chat }), ...rest });
defineAgent({ runtime: langchain(), model: chat, ...rest });
other({ model: "default" });`),
  ).toEqual([]);
});
