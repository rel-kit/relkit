/** Versioning adds a Node entry only for a functional Node run of the versioned bytes, and claims only the steps that passed. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assembleNodeCapabilities } from "../../scripts/create-capability-node.ts";
import { nodeSummary } from "../../scripts/create-capability-node-summary.ts";
import {
  FUNCTIONAL_STEPS,
  FunctionalSteps,
  parseEnv,
  runFunctional,
  type NodeCreationReport,
} from "../../scripts/node-creation-functional.ts";
import { templateDigest } from "../../scripts/release-create-evidence.ts";

const root = await mkdtemp(join(tmpdir(), "relkit-capability-node-"));
afterAll(() => rm(root, { recursive: true, force: true }));

for (const template of ["minimal", "api", "agent", "fullstack", "tasks"]) {
  await mkdir(join(root, "templates/default/v1", template), { recursive: true });
  await writeFile(join(root, "templates/default/v1", template, "package.json"), `"${template}"\n`);
}

/** Writes one Node run's report as `node-creation-smoke-run.ts --functional` does. */
async function ran(
  results: string,
  template: string,
  node: string,
  change?: (report: { -readonly [K in keyof NodeCreationReport]: NodeCreationReport[K] }) => void,
) {
  const report = {
    protocol: "relkit.node-creation-result" as const,
    version: 1 as const,
    release: "1.1.0",
    template,
    manager: "npm" as const,
    node: `${node}.11.0`,
    templateDigest: await templateDigest(join(root, "templates/default/v1", template)),
    steps: FUNCTIONAL_STEPS.map((name) => ({ name, outcome: "passed" as const })),
    passed: true,
  };
  change?.(report);
  await mkdir(join(results, template), { recursive: true });
  await writeFile(join(results, template, `node-${node}.json`), JSON.stringify(report));
}

test("no Node runs leave every template and Node version out with a reason", async () => {
  const assembly = await assembleNodeCapabilities(root, join(root, "missing"), "1.1.0");
  expect(assembly.entries).toEqual([]);
  expect(assembly.omitted).toHaveLength(10);
  expect(assembly.omitted[0]).toEqual({
    template: "minimal",
    node: "22",
    reason: "not run: no report",
  });
});

test("only runs of the versioned release, Node major and template bytes that passed count", async () => {
  const results = join(root, "results");
  await ran(results, "minimal", "22");
  await ran(results, "minimal", "24", (report) => {
    report.steps = report.steps.map((step) =>
      step.name === "start and health"
        ? { name: step.name, outcome: "not run", reason: "needs Redis" }
        : step,
    );
  });
  await ran(results, "api", "22", (report) => {
    report.templateDigest = "0".repeat(64);
  });
  await ran(results, "api", "24", (report) => {
    report.release = "1.0.0";
  });
  await ran(results, "agent", "22", (report) => {
    report.node = "20.1.0";
  });
  await ran(results, "agent", "24", (report) => {
    report.passed = false;
    report.steps = report.steps.map((step) =>
      step.name === "build" ? { name: step.name, outcome: "failed" } : step,
    );
  });
  await mkdir(join(results, "fullstack"), { recursive: true });
  await writeFile(join(results, "fullstack", "node-22.json"), "{");

  const assembly = await assembleNodeCapabilities(root, results, "1.1.0");
  expect(assembly.entries.map((entry) => [entry.template, entry.identity.node])).toEqual([
    ["minimal", "22.11.0"],
    ["minimal", "24.11.0"],
  ]);
  expect(assembly.entries[0]).toMatchObject({
    examples: true,
    // The package manager is recorded, so the entry applies only to an npm project.
    identity: { release: "1.1.0", template: "default/v1/minimal", packageManager: "npm" },
    smokeEvidence: "create-capabilities/1.1.0/node-22/minimal.json",
  });
  // A step that did not run is never claimed.
  expect(assembly.entries[1]?.steps).toEqual(["create", "tests", "check", "typecheck", "build"]);
  const reasons = Object.fromEntries(
    assembly.omitted.map((item) => [`${item.template}@${item.node}`, item.reason]),
  );
  expect(reasons["api@22"]).toStartWith("created from other template bytes: digest 0000");
  expect(reasons["api@24"]).toBe("ran another release: 1.0.0 is not 1.1.0");
  expect(reasons["agent@22"]).toBe("ran another Node version: 20.1.0 is not Node 22");
  expect(reasons["agent@24"]).toBe("a step failed: build");
  expect(reasons["fullstack@22"]).toStartWith("unreadable report:");

  const summary = nodeSummary(assembly).join("\n");
  expect(summary).toContain(
    "| `minimal` | 24.11.0 | create, tests, check, typecheck, build | start and health (needs Redis) |",
  );
  expect(summary).toContain("- `agent` on Node 24: a step failed: build");
});

test("the functional run records failed and never-reached steps", async () => {
  const steps = new FunctionalSteps();
  await steps.run("create", async () => {});
  await expect(
    steps.run("tests", async () => {
      throw new Error("Vitest failed");
    }),
  ).rejects.toThrow("Vitest failed");
  expect(steps.list().map((step) => step.outcome)).toEqual([
    "passed",
    "failed",
    "not run",
    "not run",
    "not run",
    "not run",
  ]);
  expect(steps.list()[2]?.reason).toBe("an earlier step failed");
  // Node's parser reads quotes and comments; a connection left empty stays unset.
  expect(parseEnv('# note\nLOG_LEVEL=info\nREDIS_URL=\nNAME="a b" # inline\n')).toEqual({
    LOG_LEVEL: "info",
    NAME: "a b",
  });
});

test("a failing typecheck is recorded against typecheck alone, never against create", async () => {
  const steps = new FunctionalSteps();
  const ran: string[] = [];
  await expect(
    runFunctional(
      steps,
      async () => "project",
      async (project, after) => {
        ran.push(project);
        await after.run("tests", async () => {});
        await after.run("check", async () => {});
        await after.run("typecheck", async () => {
          throw new Error("tsc exited with 2");
        });
      },
    ),
  ).rejects.toThrow("tsc exited with 2");
  expect(ran).toEqual(["project"]);
  expect(steps.list().map((step) => [step.name, step.outcome])).toEqual([
    ["create", "passed"],
    ["tests", "passed"],
    ["check", "passed"],
    ["typecheck", "failed"],
    ["build", "not run"],
    ["start and health", "not run"],
  ]);
});
