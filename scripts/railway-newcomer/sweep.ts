/**
 * Sweep of the Railway workspace the newcomer test deploys into. The test deletes its project in a
 * `finally` block, which never runs when the runner is cancelled, so a run first deletes every
 * `relkit-test-*` project older than a day. The sweep deletes by name, so it refuses to delete
 * anything when the workspace holds a project without that prefix: such a workspace is not the one
 * used for nothing else.
 *
 *   bun scripts/railway-newcomer/sweep.ts [--workspace <Railway workspace ID or name>]
 *
 * The workspace defaults to `RAILWAY_WORKSPACE`; the CLI reads `RAILWAY_API_TOKEN`.
 */
import { tmpdir } from "node:os";
import { railway } from "./railway.js";

/** Prefix of every project the newcomer test creates. */
export const TEST_PROJECT_PREFIX = "relkit-test-";

/** Age after which a test project counts as left behind. */
export const LEFTOVER_AGE_MS = 24 * 60 * 60 * 1000;

/** A project of the workspace, as the sweep sees it. */
export interface WorkspaceProject {
  readonly id: string;
  readonly name: string;
  /** ISO 8601 creation time. */
  readonly createdAt: string;
  /**
   * When Railway removes the project. `railway delete` only schedules the deletion (48 hours
   * later) and stops its deployments at once, so a project with this set is already handled.
   */
  readonly deletedAt?: string | null;
}

/** The Railway operations the sweep needs. */
export interface SweepClient {
  /** @returns Every project of the workspace, including those scheduled for deletion. */
  projects(): Promise<readonly WorkspaceProject[]>;
  /** Deletes one project. @param id - Project ID. */
  deleteProject(id: string): Promise<void>;
}

/** What one sweep did. */
export interface SweepOutcome {
  readonly deleted: readonly string[];
  readonly kept: readonly string[];
}

/**
 * Deletes the test projects older than a day, after checking that the workspace holds nothing else.
 * @param client - Railway operations.
 * @param now - Current time in milliseconds.
 * @param log - Progress output.
 * @returns The names deleted and the test projects kept because they are recent.
 */
export async function sweepTestProjects(
  client: SweepClient,
  now: number,
  log: (message: string) => void = () => undefined,
): Promise<SweepOutcome> {
  const projects = await client.projects();
  const foreign = projects.filter((project) => !project.name.startsWith(TEST_PROJECT_PREFIX));
  if (foreign.length > 0)
    throw new Error(
      `Refusing to sweep: the Railway workspace holds ${foreign.length} project(s) without the ` +
        `${TEST_PROJECT_PREFIX} prefix (${foreign.map((project) => project.name).join(", ")}). ` +
        "The newcomer test needs a workspace used for nothing else.",
    );
  const deleted: string[] = [];
  const kept: string[] = [];
  for (const project of projects) {
    if (project.deletedAt) continue;
    const created = Date.parse(project.createdAt);
    if (Number.isFinite(created) && now - created > LEFTOVER_AGE_MS) {
      await client.deleteProject(project.id);
      log(`Deleted ${project.name}, created ${project.createdAt}`);
      deleted.push(project.name);
    } else kept.push(project.name);
  }
  log(`Swept the workspace: ${deleted.length} deleted, ${kept.length} recent test project(s) kept`);
  return { deleted, kept };
}

/**
 * Runs one GraphQL document through `railway api`.
 * @param query - GraphQL document.
 * @returns The `data` member of the answer.
 */
async function graphql<T>(query: string): Promise<T> {
  const answer = JSON.parse(await railway(tmpdir(), ["api", query])) as {
    data?: T;
    errors?: unknown;
  };
  if (answer.data === undefined || answer.errors !== undefined)
    throw new Error(`Railway answered with errors: ${JSON.stringify(answer.errors)}`);
  return answer.data;
}

/**
 * Creates the client over the Railway CLI for one workspace.
 * @param workspace - Workspace ID or name.
 * @returns The live client.
 */
export function railwaySweepClient(workspace: string): SweepClient {
  return {
    projects: async () => {
      const { me } = await graphql<{ me: { workspaces: { id: string; name: string }[] } }>(
        "query { me { workspaces { id name } } }",
      );
      const matches = me.workspaces.filter(
        (entry) => entry.id === workspace || entry.name === workspace,
      );
      if (matches.length !== 1)
        throw new Error(`RAILWAY_WORKSPACE names ${matches.length} workspaces of this token.`);
      const { projects } = await graphql<{
        projects: {
          pageInfo: { hasNextPage: boolean };
          edges: { node: WorkspaceProject }[];
        };
      }>(
        `query { projects(workspaceId: ${JSON.stringify(matches[0]?.id)}, first: 100) { pageInfo { hasNextPage } edges { node { id name createdAt deletedAt } } } }`,
      );
      // A partial list could hide a project without the prefix, so refuse instead of guessing.
      if (projects.pageInfo.hasNextPage)
        throw new Error("The Railway workspace holds more than 100 projects; sweep it by hand.");
      return projects.edges.map((edge) => edge.node);
    },
    deleteProject: async (id) => {
      await railway(tmpdir(), ["delete", "--project", id, "--yes", "--json"]);
    },
  };
}

async function main(): Promise<void> {
  const index = process.argv.indexOf("--workspace");
  const workspace = index < 0 ? process.env.RAILWAY_WORKSPACE : process.argv[index + 1];
  if (workspace === undefined || workspace === "")
    throw new Error("Set RAILWAY_WORKSPACE: the sweep runs only in a named workspace.");
  await sweepTestProjects(railwaySweepClient(workspace), Date.now(), (message) =>
    console.log(message),
  );
}

if (import.meta.main) await main();
