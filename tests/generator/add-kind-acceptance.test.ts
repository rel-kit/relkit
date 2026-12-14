/** Verifies grouped scaffolding through installed public creation/addition APIs. */
import { expect } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkProject } from "../../packages/cli/src/commands/check.ts";
import { createRegistrationPlan, type ApplicationGraph } from "relkit/graph";
import {
  ADD_FAILURE_CODES,
  normalizeAddRequest,
  planAdd,
} from "../../packages/cli/src/scaffolding/index.ts";
import { project, add, linkDependencies, releaseVersion } from "./add-acceptance-fixture.js";
import { standaloneRequests } from "./add-acceptance-cases.js";
import {
  addedDiagnostics,
  registerAddCleanup,
  starterFiles,
  addTest as test,
} from "./add-acceptance-fixture.js";

registerAddCleanup();

test("every standalone add kind compiles in every starter", async () => {
  for (const template of ["minimal", "api", "agent", "fullstack"] as const) {
    const root = await project(template);
    const starter = starterFiles(root);
    for (const args of standaloneRequests) await add(root, [...args, "--no-install"]);
    await linkDependencies(root);
    const result = await checkProject({ projectRoot: root });
    // The starters keep default exports until they are migrated; every added file is named.
    expect(addedDiagnostics(result.diagnostics, starter)).toEqual([]);
    const graph = JSON.parse(result.outputs.graph) as ApplicationGraph;
    // The starters' hello lists its members and toolbox is created that way (design D1).
    for (const [from, to] of [
      ["hello.findOrder", "hello.lookUpOrder"],
      ["toolbox.findOrder", "toolbox.lookUpOrder"],
    ]) {
      expect(graph.edges).toContainEqual({ from, kind: "exposes-as-tool", to });
    }
  }
}, 30_000);

/** Every service-scoped kind, added to the list service `billing`. */
const listRequests = [
  ["service", "Billing"],
  ["error", "Issue", "--service", "billing"],
  ["event", "Updated", "--service", "billing"],
  ["function", "Work", "--service", "billing"],
  ["event-function", "On Updated", "--service", "billing", "--event", "billing.updated"],
  ["task", "Work", "--service", "billing"],
  ["job", "Nightly Work", "--service", "billing", "--target", "billing.work"],
  ["cache", "State", "--service", "billing"],
  ["bucket", "Files", "--service", "billing"],
  ["tool", "Run Work", "--service", "billing", "--target", "billing.work"],
  ["prompt", "Policy", "--service", "billing", "--text", "Be concise."],
  [
    ...["agent", "Worker", "--service", "billing"],
    ...["--tool", "billing.runWork", "--prompt", "billing.policy"],
  ],
  ["constants", "Limits", "--service", "billing"],
] as const;

/** Every source file's text, by project-relative path. */
const sources = async (root: string) =>
  new Map(
    await Promise.all(
      [...starterFiles(root)]
        .filter((path) => /\.tsx?$/.test(path))
        .map(async (path) => [path, await readFile(join(root, path), "utf8")] as const),
    ),
  );

test("every kind added to a list service is named in its lists and has no id it does not need", async () => {
  const root = await project("minimal");
  const starter = starterFiles(root);
  const before = await sources(root);
  for (const args of listRequests) await add(root, [...args, "--no-install"]);
  await linkDependencies(root);
  const result = await checkProject({ projectRoot: root });
  expect(addedDiagnostics(result.diagnostics, starter)).toEqual([]);
  const service = await readFile(join(root, "src/services/billing/service.ts"), "utf8");
  expect(service).toContain('functions: ["billing.example", "billing.work"]');
  expect(service).toContain('events: ["billing.updated"]');
  expect(service).toContain('tasks: ["billing.work"]');
  expect(service).toContain('jobs: ["billing.nightlyWork"]');
  const cache = await readFile(join(root, "src/services/billing/cache/state.cache.ts"), "utf8");
  expect(cache).toContain("export const state = defineCache({");
  expect(cache).not.toContain("id:");
  // No add edits a descriptor that existed before it.
  for (const [path, text] of before)
    expect(await readFile(join(root, path), "utf8"), path).toBe(text);
  // A route into a list service is a defineRoutes map naming the function (design D8).
  await add(root, [
    ...["route", "/work", "--mode", "service-route"],
    ...["--service", "billing", "--map", "GET=work", "--no-install"],
  ]);
  expect(await readFile(join(root, "src/routes/work/route.ts"), "utf8")).toContain(
    'GET: "billing.work"',
  );
}, 60_000);
