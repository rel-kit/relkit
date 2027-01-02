/**
 * An agent keeps the prompt it imports as its `instructions`, and a prompt without an `id` gets a
 * new process-local one each time its file is evaluated. The check can name the prompt only when
 * both files were evaluated by one process, so a warm evaluator started from a cached check must
 * evaluate the prompt again with an agent that is new since then
 * (https://github.com/rel-kit/relkit/issues/305).
 */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { cachedDevelopmentCheckEffect } from "../../src/commands/dev-check-cached.js";
import { createDevChecker } from "../../src/commands/dev-check.js";
import { projectCapabilitiesLayer } from "../../src/services/project-capabilities.js";
import type { CheckResult } from "../../src/commands/check-result.types.js";
import type { DevChecker } from "../../src/commands/dev-check-client.types.js";
import { createDevFixture } from "./dev-reload.fixture.js";

const fixture = createDevFixture();
const checkers: DevChecker[] = [];
// The check loads the integration an agent's adapter names.
mkdirSync(join(fixture.root, "node_modules/@relkit"), { recursive: true });
symlinkSync(
  resolve(import.meta.dir, "../../../../integrations/packages/langchain"),
  join(fixture.root, "node_modules/@relkit/langchain"),
  "dir",
);

afterAll(async () => {
  for (const checker of checkers) await Effect.runPromise(checker.close);
  fixture.remove();
}, 60_000);

/** Starts a checker whose processes end with the file. */
function startChecker(): DevChecker {
  const checker = createDevChecker();
  checkers.push(checker);
  return checker;
}

/** An agent of the service `gamma` that imports one of the service's prompts. */
function agentSource(name: string, prompt = "policy", tools = "[]"): string {
  return `import { defineAgent } from "relkit/agents";
import { defineAgentRuntime } from "relkit/agent-adapters";
import { z } from "zod";
import { ${prompt} } from "../prompts/${prompt}.prompt.js";

export const ${name} = defineAgent({
  runtime: defineAgentRuntime({
    adapterId: "langchain",
    integrationId: "langchain",
    options: {},
    extend: () => ({ model: { name: "local" } }),
  }),
  input: z.object({}),
  output: z.object({}),
  instructions: ${prompt},
  tools: ${tools},
  limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
});
`;
}

/** The function behind the tool an agent of `gamma` lists by name. */
const functionSource = `import { defineFunction } from "relkit";
import { z } from "zod";

export const lookUp = defineFunction({
  description: "Looks a policy up.",
  input: z.object({}),
  output: z.object({}),
  handler: async () => ({}),
});
`;

const toolSource = `import { defineTool } from "relkit/tools";

export const findPolicy = defineTool({
  description: "Finds a policy.",
  target: "gamma.lookUp",
  sideEffect: "read",
  approval: "never",
});
`;

/** Runs one development check through the cache, as `relkit dev` does at its start. */
async function check(checker: DevChecker, generationId: string) {
  const request = { projectRoot: fixture.root, generationId, cache: "reuse" } as const;
  return Effect.runPromise(
    cachedDevelopmentCheckEffect(checker, request).pipe(Effect.provide(projectCapabilitiesLayer)),
  );
}

/** The prompt ID of each agent in the graph of a check. */
function promptIds(result: CheckResult): Readonly<Record<string, string | undefined>> {
  const { nodes } = JSON.parse(result.outputs.graph) as {
    readonly nodes: readonly {
      readonly kind: string;
      readonly id: string;
      readonly instructions?: { readonly promptId?: string };
    }[];
  };
  return Object.fromEntries(
    nodes
      .filter(({ kind }) => kind === "agent")
      .map(({ id, instructions }) => [id, instructions?.promptId]),
  );
}

/** The errors of a check; an agent whose prompt has no stored ID is one. */
function errors(result: CheckResult) {
  return result.diagnostics.filter(({ severity }) => severity === "error");
}

/** Starts a checker from the cached check of the files as they are. */
async function cachedStart(): Promise<DevChecker> {
  const checker = startChecker();
  const result = await check(checker, "cached");
  expect(result.cache?.kind).toBe("hit");
  return checker;
}

/** Checks again in a running checker, as a save does. */
function save(checker: DevChecker, generationId: string): Promise<CheckResult> {
  return Effect.runPromise(checker.check({ projectRoot: fixture.root, generationId }));
}

beforeAll(async () => {
  fixture.write(
    "src/services/gamma/service.ts",
    'import { defineService } from "relkit";\n\nexport const gamma = defineService({});\n',
  );
  for (const name of ["policy", "tone"])
    fixture.write(
      `src/services/gamma/prompts/${name}.prompt.ts`,
      `import { definePrompt } from "relkit";\n\nexport const ${name} = definePrompt("Be brief.");\n`,
    );
  for (const name of ["first", "second"])
    fixture.write(`src/services/gamma/agents/${name}.agent.ts`, agentSource(name));
  const cold = await check(startChecker(), "cold");
  expect(errors(cold)).toEqual([]);
  expect(promptIds(cold)).toEqual({
    "gamma.first": "gamma.policy",
    "gamma.second": "gamma.policy",
  });
}, 120_000);

test("editing one of two agents that share a prompt keeps both", async () => {
  const warm = await cachedStart();
  expect(errors(await save(warm, "unchanged"))).toEqual([]);
  expect(warm.reimported()).toEqual([]);
  const file = "src/services/gamma/agents/first.agent.ts";
  fixture.write(file, `${agentSource("first")}// edited\n`);
  const edited = await save(warm, "edited");

  expect(errors(edited)).toEqual([]);
  expect(promptIds(edited)).toEqual({
    "gamma.first": "gamma.policy",
    "gamma.second": "gamma.policy",
  });

  // The process has not evaluated the other prompt yet: only the cached check has.
  fixture.write(file, agentSource("first", "tone"));
  const moved = await save(warm, "moved");
  fixture.write(file, agentSource("first"));
  expect(errors(moved)).toEqual([]);
  expect(promptIds(moved)).toEqual({ "gamma.first": "gamma.tone", "gamma.second": "gamma.policy" });
}, 120_000);

test("an agent added after a cached start names an existing prompt", async () => {
  const warm = await cachedStart();
  fixture.write("src/services/gamma/agents/third.agent.ts", agentSource("third"));
  const added = await save(warm, "added");

  expect(errors(added)).toEqual([]);
  expect(promptIds(added)).toEqual({
    "gamma.first": "gamma.policy",
    "gamma.second": "gamma.policy",
    "gamma.third": "gamma.policy",
  });
}, 120_000);

test("an agent that failed to load does not cost another agent its prompt", async () => {
  expect(errors(await check(startChecker(), "cold-third"))).toEqual([]);
  const warm = await cachedStart();
  const file = "src/services/gamma/agents/second.agent.ts";
  fixture.write(file, `${agentSource("second")}throw new Error("not finished");\n`);
  const broken = await save(warm, "broken");
  fixture.write(file, agentSource("second"));
  const repaired = await save(warm, "repaired");

  expect(errors(broken).map(({ code }) => code)).toContain("RELKIT_EVALUATOR_IMPORT_FAILED");
  expect(errors(repaired)).toEqual([]);
  expect(promptIds(repaired)).toEqual({
    "gamma.first": "gamma.policy",
    "gamma.second": "gamma.policy",
    "gamma.third": "gamma.policy",
  });
}, 120_000);

test("editing the function behind an agent's named tool keeps the agent's prompt", async () => {
  fixture.write("src/services/gamma/functions/look-up.function.ts", functionSource);
  fixture.write("src/services/gamma/tools/find-policy.tool.ts", toolSource);
  fixture.write(
    "src/services/gamma/agents/second.agent.ts",
    agentSource("second", "policy", '["gamma.findPolicy"]'),
  );
  expect(errors(await check(startChecker(), "cold-tool"))).toEqual([]);
  const warm = await cachedStart();

  // The agent is evaluated again because it names the tool, not because a file it imports changed.
  fixture.write("src/services/gamma/functions/look-up.function.ts", `${functionSource}// edited\n`);
  const edited = await save(warm, "function-edited");

  expect(warm.reimported()).toContain("src/services/gamma/agents/second.agent.ts");
  expect(errors(edited)).toEqual([]);
  expect(promptIds(edited)["gamma.second"]).toBe("gamma.policy");
}, 120_000);
