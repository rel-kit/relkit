/** Every workflow that creates projects per template or Node major runs the lists creation declares. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { CREATE_TEMPLATES } from "../../packages/create-relkit/src/options.ts";
import { NODE_MAJORS } from "../../scripts/create-capability-node.ts";

const root = resolve(import.meta.dir, "../..");

/** Workflow file and job whose matrix lists templates, and whether it lists Node majors too. */
const MATRICES = [
  ["release-readiness.yml", "creation-capability", false],
  ["release-readiness.yml", "node-creation-capability", true],
  ["creation-canary.yml", "canary", false],
  ["creation-canary.yml", "node-canary", true],
  ["creation-canary-candidate.yml", "canary", false],
  ["checks.yml", "fresh-clone-typecheck", false],
] as const;

test("every creation matrix runs every template, and every Node matrix every recorded Node major", async () => {
  for (const [file, job, node] of MATRICES) {
    const workflow = Bun.YAML.parse(
      await readFile(resolve(root, ".github/workflows", file), "utf8"),
    ) as { jobs: Record<string, { strategy?: { matrix?: Record<string, unknown> } }> };
    const matrix = workflow.jobs[job]?.strategy?.matrix;
    expect(matrix?.["template"], `${file} ${job}`).toEqual([...CREATE_TEMPLATES]);
    if (node) expect(matrix?.["node"], `${file} ${job}`).toEqual([...NODE_MAJORS]);
  }
});
