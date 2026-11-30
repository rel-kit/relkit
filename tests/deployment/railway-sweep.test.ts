/**
 * Runs the sweep of the Railway test workspace against a stubbed Railway client: it deletes only
 * the `relkit-test-*` projects older than a day, keeps a run's fresh project, and deletes nothing
 * when the workspace holds a project without the prefix.
 */
import { expect, test } from "bun:test";
import {
  LEFTOVER_AGE_MS,
  sweepTestProjects,
  type SweepClient,
  type WorkspaceProject,
} from "../../scripts/railway-newcomer/sweep.ts";

const NOW = Date.parse("2026-11-30T12:00:00.000Z");

/**
 * Builds a project created some time before `NOW`.
 * @param name - Project name.
 * @param ageMs - Age in milliseconds.
 * @returns The project.
 */
function project(name: string, ageMs: number): WorkspaceProject {
  return { id: `id-${name}`, name, createdAt: new Date(NOW - ageMs).toISOString() };
}

/**
 * Builds a stub client over a fixed list of projects.
 * @param projects - What the workspace holds.
 * @returns The client and the IDs it was asked to delete.
 */
function stub(projects: readonly WorkspaceProject[]) {
  const deletions: string[] = [];
  const client: SweepClient = {
    projects: async () => projects,
    deleteProject: async (id) => {
      deletions.push(id);
    },
  };
  return { client, deletions };
}

test("deletes the test projects older than a day and keeps the recent ones", async () => {
  const { client, deletions } = stub([
    project("relkit-test-old", LEFTOVER_AGE_MS + 60_000),
    project("relkit-test-older", 3 * LEFTOVER_AGE_MS),
    project("relkit-test-sibling-leg", 5 * 60_000),
    project("relkit-test-almost-a-day", LEFTOVER_AGE_MS - 60_000),
  ]);
  const outcome = await sweepTestProjects(client, NOW);
  expect(deletions).toEqual(["id-relkit-test-old", "id-relkit-test-older"]);
  expect(outcome.deleted).toEqual(["relkit-test-old", "relkit-test-older"]);
  expect(outcome.kept).toEqual(["relkit-test-sibling-leg", "relkit-test-almost-a-day"]);
});

test("refuses to run and deletes nothing in a workspace that holds another project", async () => {
  const { client, deletions } = stub([
    project("relkit-test-old", 3 * LEFTOVER_AGE_MS),
    project("billing-api", 30 * LEFTOVER_AGE_MS),
  ]);
  await expect(sweepTestProjects(client, NOW)).rejects.toThrow(
    "Refusing to sweep: the Railway workspace holds 1 project(s) without the relkit-test- prefix (billing-api)",
  );
  expect(deletions).toEqual([]);
});

test("a name that only contains the prefix is another project", async () => {
  const { client, deletions } = stub([project("my-relkit-test-app", 3 * LEFTOVER_AGE_MS)]);
  await expect(sweepTestProjects(client, NOW)).rejects.toThrow("Refusing to sweep");
  expect(deletions).toEqual([]);
});

test("an empty workspace is swept without deleting anything", async () => {
  const { client, deletions } = stub([]);
  expect(await sweepTestProjects(client, NOW)).toEqual({ deleted: [], kept: [] });
  expect(deletions).toEqual([]);
});

test("leaves alone a test project whose deletion is already scheduled", async () => {
  const scheduled = {
    ...project("relkit-test-scheduled", 3 * LEFTOVER_AGE_MS),
    deletedAt: new Date(NOW + LEFTOVER_AGE_MS).toISOString(),
  };
  const { client, deletions } = stub([scheduled, project("relkit-test-old", 2 * LEFTOVER_AGE_MS)]);
  const outcome = await sweepTestProjects(client, NOW);
  expect(deletions).toEqual(["id-relkit-test-old"]);
  expect(outcome.deleted).toEqual(["relkit-test-old"]);
  expect(outcome.kept).toEqual([]);
});
