/**
 * GitHub refuses to start a run (`startup_failure`) when a job of a called workflow asks for a
 * permission the calling job does not grant; act does not check this, so local CI cannot catch it.
 * This test compares every `uses: ./.github/workflows/...` call with the workflow it calls.
 */
import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { permissionViolations, type Workflow } from "../../scripts/workflow-permissions.ts";

const root = resolve(import.meta.dir, "../..");

async function workflows(): Promise<Record<string, Workflow>> {
  const directory = resolve(root, ".github/workflows");
  const names = (await readdir(directory)).filter((name) => /\.ya?ml$/u.test(name));
  const entries = await Promise.all(
    names.map(async (name) => [
      `.github/workflows/${name}`,
      Bun.YAML.parse(await readFile(resolve(directory, name), "utf8")) as Workflow,
    ]),
  );
  return Object.fromEntries(entries);
}

test("no called workflow's job asks for a permission its calling job does not grant", async () => {
  expect(permissionViolations(await workflows())).toEqual([]);
});

test("the guard catches the actions permission that stopped run 48819281430", async () => {
  const all = await workflows();
  const readiness = all[".github/workflows/release-readiness.yml"]!;
  // The block 6b7343366 removed from the Node creation legs.
  const broken = {
    ...all,
    ".github/workflows/release-readiness.yml": {
      ...readiness,
      jobs: {
        ...readiness.jobs,
        "node-creation-capability": {
          ...readiness.jobs["node-creation-capability"],
          permissions: { actions: "read" as const },
        },
      },
    },
  };
  expect(permissionViolations(broken)).toEqual([
    ".github/workflows/release-readiness.yml node-creation-capability asks for actions: read; .github/workflows/checks.yml release-readiness grants actions: none",
  ]);
});
