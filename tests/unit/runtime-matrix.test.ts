/**
 * Pull requests run the runtime HTTP suite on Bun and Node LTS, and the CI Gate, the required
 * check, fails when any of those legs fails. The gate's own shell step runs here with job results
 * as GitHub passes them, so a failing Node leg is shown to block the merge without merging.
 */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "../..");

interface WorkflowStep {
  readonly name?: string;
  readonly run?: string;
}
interface WorkflowJob {
  readonly needs?: string | readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly steps?: readonly WorkflowStep[];
  readonly strategy?: { readonly matrix?: Readonly<Record<string, unknown>> };
}

async function workflow(name: string): Promise<Readonly<Record<string, WorkflowJob>>> {
  const text = await readFile(resolve(root, ".github/workflows", name), "utf8");
  return (Bun.YAML.parse(text) as { jobs: Record<string, WorkflowJob> }).jobs;
}

test("pull requests run the api template's HTTP suite on Bun, Node 22 and Node 24", async () => {
  const job = (await workflow("core-runtimes.yml")).http!;
  expect(job.strategy?.matrix?.runtime).toEqual([
    { name: "Bun 1.3.10", kind: "bun", node: "24" },
    { name: "Node 22", kind: "node", node: "22" },
    { name: "Node 24", kind: "node", node: "24" },
  ]);
  const runs = (job.steps ?? []).map((step) => step.run ?? "").join("\n");
  expect(runs).toContain(
    'bun scripts/runtime-http-suite.ts --runtime "${{ matrix.runtime.kind }}"',
  );
  expect(runs).toContain("packages/relkit/tests/runtime/vitest.config.ts");
});

test("a failing Node leg fails the CI Gate", async () => {
  const jobs = await workflow("checks.yml");
  expect((jobs["core-runtimes"] as { uses?: string }).uses).toBe(
    "./.github/workflows/core-runtimes.yml",
  );
  const gate = jobs["ci-gate"]!;
  expect(gate.needs).toContain("core-runtimes");
  expect(gate.env?.CORE_RUNTIMES_RESULT).toBe("${{ needs.core-runtimes.result }}");
  const script = gate.steps?.find((step) => step.name === "Require fast safety jobs")?.run;
  expect(script).toContain('selected "$CORE" "$CORE_RUNTIMES_RESULT"');
  const results = Object.fromEntries(
    Object.keys(gate.env ?? {}).map(
      (name) => [name, name.endsWith("_RESULT") ? "success" : "true"] as const,
    ),
  );
  const run = (overrides: Record<string, string>) =>
    Bun.spawnSync(["bash", "-e", "-c", script!], {
      env: { PATH: process.env.PATH ?? "", ...results, ...overrides },
    }).exitCode;
  expect(run({})).toBe(0);
  // GitHub reports a called workflow as failed when any leg of a job fails, such as Node 22 alone.
  expect(run({ CORE_RUNTIMES_RESULT: "failure" })).not.toBe(0);
  expect(run({ CORE_RUNTIMES_RESULT: "cancelled" })).not.toBe(0);
  expect(run({ CORE_RUNTIMES_RESULT: "skipped" })).not.toBe(0);
});

test("the nightly creation canary also serves every template on Node 22 and 24", async () => {
  const jobs = await workflow("creation-canary.yml");
  const node = jobs["node-canary"]!;
  expect(node.strategy?.matrix).toEqual({
    template: ["minimal", "api", "agent", "fullstack", "tasks"],
    node: ["22", "24"],
  });
  const runs = (node.steps ?? []).map((step) => step.run ?? "").join("\n");
  expect(runs).toContain("relkit build --runtime node");
  expect(runs).toContain("node .relkit/build/server/index.js");
  expect(runs).toContain("gh issue create");
  expect(jobs.canary?.strategy?.matrix?.template).toEqual(node.strategy?.matrix?.template);
});

test("pull requests create with npx and pnpm dlx and run dev on Node 22 and 24 without Bun", async () => {
  const jobs = await workflow("core-runtimes.yml");
  const pack = jobs["node-creation-pack"]!;
  expect((pack.steps ?? []).map((step) => step.run ?? "").join("\n")).toContain(
    "bun scripts/node-creation-smoke.ts --out node-smoke",
  );
  const node = jobs["node-creation"]!;
  expect(node.needs).toBe("node-creation-pack");
  expect(node.strategy?.matrix).toEqual({ node: ["22", "24"], manager: ["npm", "pnpm"] });
  const uses = (node.steps ?? []).map((step) => (step as { uses?: string }).uses ?? "").join("\n");
  // The leg installs Node and pnpm only; setup-bun never runs there.
  expect(uses).not.toContain("setup-bun");
  const runs = (node.steps ?? []).map((step) => step.run ?? "").join("\n");
  expect(runs).toContain(
    'node node-smoke/smoke.mjs --package-manager "${{ matrix.manager }}" --require-no-bun',
  );
});

test("Workers runs nightly: the HTTP suite and the clients' conformance in workerd", async () => {
  const text = await readFile(resolve(root, ".github/workflows/workers-runtime.yml"), "utf8");
  const parsed = Bun.YAML.parse(text) as {
    on: { schedule?: readonly { cron: string }[] };
    jobs: Record<string, WorkflowJob>;
  };
  expect(parsed.on.schedule?.length).toBe(1);
  const steps = parsed.jobs["workers-runtime"]?.steps ?? [];
  const runs = steps.map((step) => step.run ?? "").join("\n");
  expect(runs).toContain("bun scripts/runtime-http-suite.ts --runtime workers");
  expect(runs).toContain("bun test integrations/packages/cloudflare/tests");
});
