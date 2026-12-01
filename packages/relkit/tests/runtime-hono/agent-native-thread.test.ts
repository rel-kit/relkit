/**
 * The thread an adapter's native persistence sees is scoped to the application, environment,
 * state profile and epoch, agent and owner, so two owners or two agents that choose the same
 * public thread ID never share a LangGraph checkpoint or a DeepAgents bucket prefix.
 */
import { expect, test } from "vitest";
import { agentNativeThreadId } from "../../src/runtime-hono/agent-native-thread.js";

const scope = {
  applicationId: "shop",
  environment: "production",
  profile: "default",
  providerEpoch: "epoch-1",
  agentId: "support.assistant",
  ownerScope: "sha256:alice",
};

test("a public thread maps to one stable native thread that does not reveal its ID", () => {
  const native = agentNativeThreadId(scope, "support:1");
  expect(native).toMatch(/^relkit-thread:[0-9a-f]{64}$/);
  expect(agentNativeThreadId({ ...scope }, "support:1")).toBe(native);
  expect(native).not.toContain("support:1");
});

test("each part of the scope separates native threads", () => {
  const native = agentNativeThreadId(scope, "support:1");
  for (const changed of [
    { ownerScope: "sha256:bob" },
    { agentId: "support.other" },
    { applicationId: "other-shop" },
    { environment: "staging" },
    { profile: "agents" },
    { providerEpoch: "epoch-2" },
  ])
    expect(agentNativeThreadId({ ...scope, ...changed }, "support:1")).not.toBe(native);
  expect(agentNativeThreadId(scope, "support:2")).not.toBe(native);
});
