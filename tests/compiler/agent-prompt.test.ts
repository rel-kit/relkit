/**
 * The prompt an agent names in `instructions` must have a stored ID when the check ends: the build
 * refuses a graph with a process-local one, so the check reports it first
 * (https://github.com/rel-kit/relkit/issues/305).
 */
import { expect, test } from "bun:test";
import { validateGraphShape } from "relkit/graph";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";
import { file, schema, service } from "./name-form-harness.ts";

const root = "src/services/orders";
const agentFile = `${root}/agents/helper.agent.ts`;

/** An agent whose `instructions` is the prompt with `promptId`, as the evaluator snapshots it. */
function agentWith(promptId: string): ExtractedDescriptor {
  const agent = file("agent", agentFile, "helper");
  const metadata = {
    input: schema,
    output: schema,
    instructions: {
      kind: "prompt",
      id: promptId,
      ref: { kind: "prompt", id: promptId },
      value: "Be brief.",
    },
    tools: [],
    limits: { maxSteps: 4, maxToolCalls: 4, timeoutMs: 10_000 },
  };
  return { ...agent, descriptor: { ...agent.descriptor, metadata } as never };
}

/** Normalizes the service with these members; returns the prompt findings and the graph. */
function compile(members: readonly ExtractedDescriptor[]) {
  const result = normalizeCompilation({
    extracted: [service(false, []), ...members],
    projectRoot: "/workspace/app",
  });
  return {
    findings: result.diagnostics.filter(({ code }) => code === "RELKIT_AGENT_PROMPT_INVALID"),
    graph: JSON.parse(result.outputs.graph) as {
      readonly nodes: readonly { readonly kind: string; readonly instructions?: object }[];
    },
  };
}

test("an exported prompt gives the agent its stored ID", () => {
  const prompt = file("prompt", `${root}/prompts/thing-policy.prompt.ts`, "thingPolicy");
  const { findings, graph } = compile([prompt, agentWith(prompt.descriptor.id)]);
  expect(findings).toEqual([]);
  expect(graph.nodes.find(({ kind }) => kind === "agent")?.instructions).toEqual({
    promptId: "orders.thingPolicy",
  });
  expect(() => validateGraphShape(graph)).not.toThrow();
});

test("a prompt no file exports is reported on the agent's file", () => {
  const { findings } = compile([agentWith("unbound.local")]);
  expect(findings).toHaveLength(1);
  expect(findings[0]).toMatchObject({
    severity: "error",
    file: agentFile,
    message:
      'Agent "orders.helper" takes its instructions from a prompt that no file under src/ exports, so the prompt has no ID.',
  });
});

test("a prompt with an explicit id needs no export", () => {
  expect(compile([agentWith("orders.shared-policy")]).findings).toEqual([]);
});
