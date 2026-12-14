/** Tests for the `agent-connection` rule: a string `model` without `connection` names the entry
 * with `connection`, and the model part of `entry:model` stays in `model`. */
import { expect, test } from "bun:test";
import { agentConnectionRule } from "../../../src/migration/code-rules/agent-connection.js";
import { testContext } from "./fixture.js";

const run = (text: string) =>
  agentConnectionRule.apply(
    { path: "src/services/orders/agents/support.agent.ts", text },
    testContext(),
  );

test("model: entry becomes connection, and entry:model keeps the model in model", () => {
  const before = `import { defineAgent } from "relkit/agents";
export const support = defineAgent({ runtime: langchain(), model: "default", ...rest });
export const fast = defineAgent({
  runtime: aiSdk(),
  model: "smart:gpt-5-mini",
  ...rest,
});
`;
  const result = run(before);
  expect(result.findings).toEqual([]);
  expect(result.text).toBe(`import { defineAgent } from "relkit/agents";
export const support = defineAgent({ runtime: langchain(), connection: "default", ...rest });
export const fast = defineAgent({
  runtime: aiSdk(),
  connection: "smart", model: "gpt-5-mini",
  ...rest,
});
`);
  expect(run(result.text).text).toBe(result.text);
});

test("connection, a model object and an adapter's own model are left alone", () => {
  const before = `import { defineAgent } from "relkit";
defineAgent({ runtime: aiSdk(), connection: "smart", model: "gpt-5-mini", ...rest });
defineAgent({ runtime: langchain({ model: chat }), model: "default", ...rest });
defineAgent({ runtime: langchain(), model: chat, ...rest });
`;
  expect(run(before)).toEqual({ text: before, findings: [] });
});
