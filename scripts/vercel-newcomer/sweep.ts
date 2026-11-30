/**
 * Sweep of what a cancelled Vercel newcomer run leaves behind: the run deletes its project and its
 * database in a `finally` block, which never runs when the runner is cancelled. A run first deletes
 * every `relkit-test-*` project of the team older than a day, then drops the `relkit_test_*`
 * databases stamped more than a day ago. It deletes by name, so it refuses to delete anything when
 * the team holds a project without that prefix: such a team is not the one used for nothing else.
 *
 *   bun scripts/vercel-newcomer/sweep.ts
 *
 * Reads `VERCEL_TOKEN`, `VERCEL_TEAM_ID` and `RELKIT_TEST_VERCEL_DATABASE_URL`.
 */
import {
  postgresSweepClient,
  sweepTestDatabases,
  type DatabaseSweepClient,
} from "../newcomer-sweep/databases.js";
import { LEFTOVER_AGE_MS, TEST_PROJECT_PREFIX } from "../railway-newcomer/sweep.js";
import { vercelApi } from "./vercel.js";

/** A project of the team, as the sweep sees it. */
export interface TeamProject {
  readonly id: string;
  readonly name: string;
  /** Creation time in milliseconds, as Vercel reports it. */
  readonly createdAt: number;
}

/** The Vercel operations the sweep needs. */
export interface VercelSweepClient {
  /** @returns Every project of the team. */
  projects(): Promise<readonly TeamProject[]>;
  /** @param id - Project to delete, with its deployments, cron jobs and variables. */
  deleteProject(id: string): Promise<void>;
}

/** What one sweep did. */
export interface VercelSweepOutcome {
  readonly deleted: readonly string[];
  readonly kept: readonly string[];
  readonly dropped: readonly string[];
}

/**
 * Deletes the test projects and databases older than a day, after checking that the team holds
 * nothing else. The refusal comes before any deletion, the databases' included.
 * @param client - Vercel operations.
 * @param databases - Postgres operations on the test's server.
 * @param now - Current time in milliseconds.
 * @param log - Progress output.
 * @returns The project names deleted and kept, and the databases dropped.
 */
export async function sweepVercelTeam(
  client: VercelSweepClient,
  databases: DatabaseSweepClient,
  now: number,
  log: (message: string) => void = () => undefined,
): Promise<VercelSweepOutcome> {
  const projects = await client.projects();
  const foreign = projects.filter((project) => !project.name.startsWith(TEST_PROJECT_PREFIX));
  if (foreign.length > 0)
    throw new Error(
      `Refusing to sweep: the Vercel team holds ${foreign.length} project(s) without the ` +
        `${TEST_PROJECT_PREFIX} prefix (${foreign.map((project) => project.name).join(", ")}). ` +
        "The newcomer test needs a team used for nothing else.",
    );
  const deleted: string[] = [];
  const kept: string[] = [];
  for (const project of projects) {
    if (Number.isFinite(project.createdAt) && now - project.createdAt > LEFTOVER_AGE_MS) {
      await client.deleteProject(project.id);
      log(`Deleted ${project.name}, created ${new Date(project.createdAt).toISOString()}`);
      deleted.push(project.name);
    } else kept.push(project.name);
  }
  log(`Swept the team: ${deleted.length} deleted, ${kept.length} recent test project(s) kept`);
  const { dropped } = await sweepTestDatabases(databases, now, log);
  return { deleted, kept, dropped };
}

/**
 * Creates the client over the Vercel REST API for one team.
 * @param token - Vercel access token.
 * @param teamId - Team ID.
 * @returns The live client.
 */
export function vercelSweepClient(token: string, teamId: string): VercelSweepClient {
  const api = vercelApi(token, teamId);
  return {
    projects: async () => {
      const answer = (await api("GET", "/v9/projects?limit=100")) as {
        projects?: TeamProject[];
        pagination?: { next?: number | null };
      };
      // A partial list could hide a project without the prefix, so refuse instead of guessing.
      if (answer.pagination?.next != null)
        throw new Error("The Vercel team holds more than 100 projects; sweep it by hand.");
      return (answer.projects ?? []).map(({ id, name, createdAt }) => ({ id, name, createdAt }));
    },
    deleteProject: async (id) => {
      await api("DELETE", `/v9/projects/${encodeURIComponent(id)}`);
    },
  };
}

async function main(): Promise<void> {
  const { VERCEL_TOKEN, VERCEL_TEAM_ID, RELKIT_TEST_VERCEL_DATABASE_URL } = process.env;
  if (!VERCEL_TOKEN) throw new Error("Set VERCEL_TOKEN: the sweep lists the team's projects.");
  if (!VERCEL_TEAM_ID)
    throw new Error("Set VERCEL_TEAM_ID: the sweep runs only in a team used for nothing else.");
  if (!RELKIT_TEST_VERCEL_DATABASE_URL)
    throw new Error("Set RELKIT_TEST_VERCEL_DATABASE_URL: the sweep drops leftover databases.");
  await sweepVercelTeam(
    vercelSweepClient(VERCEL_TOKEN, VERCEL_TEAM_ID),
    postgresSweepClient(RELKIT_TEST_VERCEL_DATABASE_URL),
    Date.now(),
    (message) => console.log(message),
  );
}

if (import.meta.main) await main();
