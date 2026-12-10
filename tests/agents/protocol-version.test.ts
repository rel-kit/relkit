/**
 * Protocol version 1 is the adapter interface RelKit serves: an adapter value with another version
 * is refused when the agent is defined, and a package that registers `agent-execution` with another
 * version fails the check that `relkit check` and `relkit build` run before any agent starts.
 */
import { expect, test } from "bun:test";
import { defineAgentRuntime } from "relkit/agent-adapters";
import { defineAgent } from "relkit/agents";
import { GRAPH_VERSION } from "relkit/contracts";
import { s as z } from "relkit/schema";
import {
  generateRuntimeIntegrationPlan,
  RuntimeIntegrationPlanError,
} from "../../packages/cli/src/compiler/index.ts";

const portable = {
  input: z.object({ message: z.string() }),
  output: z.object({ answer: z.string() }),
  instructions: "Answer.",
  tools: [],
  limits: { maxSteps: 2, maxToolCalls: 2, timeoutMs: 1_000 },
} as const;
const echo = defineAgentRuntime({ adapterId: "echo", integrationId: "echo", options: {} });

test("an adapter value of protocol version 1 defines an agent", () => {
  expect(() => defineAgent({ ...portable, runtime: echo })).not.toThrow();
});

test("an adapter value with another protocol version is refused at definition", () => {
  const later = { ...echo, protocolVersion: 2 } as unknown as typeof echo;
  expect(() => defineAgent({ ...portable, runtime: later })).toThrow(
    "Agents require a runtime adapter, such as runtime: langchain() from @relkit/langchain",
  );
});

/** Plans the runtime integrations of one agent on `echo` against a package's registration. */
function planWith(protocolVersion: number) {
  const graph = {
    contractVersion: GRAPH_VERSION,
    appId: "app",
    nodes: [
      {
        kind: "agent",
        id: "assistant",
        runtime: { kind: "agent-runtime", integrationId: "echo", adapterId: "echo" },
      },
    ],
    edges: [],
  };
  return generateRuntimeIntegrationPlan(graph as never, "sha256:graph", [
    {
      integrationId: "echo",
      packageName: "@relkit/echo",
      packageVersion: "1.0.0",
      exportName: "./runtime",
      registrations: [{ capability: "agent-execution", adapterId: "echo", protocolVersion }],
    },
  ]);
}

test("a package that registers protocol version 1 is planned", () => {
  expect(planWith(1).integrations).toMatchObject([
    { capability: "agent-execution", adapterId: "echo", protocolVersion: 1 },
  ]);
});

test("a package that registers another protocol version fails the check", () => {
  let failure: unknown;
  try {
    planWith(2);
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(RuntimeIntegrationPlanError);
  expect(failure).toMatchObject({ code: "RELKIT_RUNTIME_INTEGRATION_IDENTITY_INVALID" });
  const message = String((failure as Error).message);
  expect(message).toContain('"@relkit/echo"');
  expect(message).toContain("agent-execution:echo protocol 1");
  expect(message).toContain("registers protocol 2");
});
