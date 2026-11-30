/**
 * The Vercel operations the newcomer deploy test needs, behind one interface so that the control
 * flow also runs against a stub. Projects and environment variables go through the REST API; the
 * deployment goes through the pinned Vercel CLI, which uploads the project and builds it remotely.
 * The token comes from `VERCEL_TOKEN`, or locally from the CLI's `vercel login` session.
 */
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

/** Vercel CLI release the test deploys with; the generated workflow pins the same one. */
export const VERCEL_TEST_CLI = "vercel@65.11.0";

/** Vercel operations used by the test, in the order the flow calls them. */
export interface VercelDriver {
  /** @returns Whether the token is valid. */
  authenticated(): Promise<boolean>;
  /** Creates a project without deployment protection. @param name - Name. @returns Its ID. */
  createProject(name: string): Promise<string>;
  /** Sets an encrypted production variable. */
  setEnv(projectId: string, key: string, value: string): Promise<void>;
  /** Uploads `projectRoot`, builds it remotely and promotes it. @returns The deployment's URL. */
  deploy(projectRoot: string, projectId: string): Promise<string>;
  /** @returns The latest deployment's recent runtime log records, one JSON record per line. */
  logs(projectId: string): Promise<string>;
  /** Deletes the project with its deployments, cron jobs and variables. */
  deleteProject(projectId: string): Promise<void>;
}

/** Longest the test waits for `vercel logs` after a failure, in ms. */
const LOG_READ_MS = 45_000;

/** @returns Where the Vercel CLI keeps its `vercel login` session on macOS and on Linux. */
export function vercelCliDirectories(): readonly string[] {
  return [
    join(homedir(), "Library", "Application Support", "com.vercel.cli"),
    join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"), "com.vercel.cli"),
  ];
}

/**
 * Finds the token: `VERCEL_TOKEN`, or the CLI's stored login.
 * @param env - Environment to read `VERCEL_TOKEN` from.
 * @param directories - Directories that may hold the CLI's `auth.json`.
 * @returns The token, if any.
 */
export async function vercelToken(
  env: Readonly<Record<string, string | undefined>> = process.env,
  directories: readonly string[] = vercelCliDirectories(),
): Promise<string | undefined> {
  if (env.VERCEL_TOKEN) return env.VERCEL_TOKEN;
  for (const directory of directories) {
    const auth = await readFile(join(directory, "auth.json"), "utf8").catch(() => undefined);
    if (auth !== undefined) return (JSON.parse(auth) as { token?: string }).token;
  }
  return undefined;
}

/**
 * Creates a caller of the Vercel REST API scoped to one team.
 * @param token - Vercel access token.
 * @param teamId - Team; the token's personal account otherwise.
 * @returns A function that sends one request and returns the parsed answer.
 */
export function vercelApi(token: string, teamId: string | undefined) {
  const scope = teamId === undefined ? "" : `teamId=${encodeURIComponent(teamId)}`;
  return async (method: string, path: string, body?: unknown) => {
    const separator = path.includes("?") ? "&" : "?";
    const response = await fetch(`https://api.vercel.com${path}${scope ? separator + scope : ""}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}: ${text}`);
    return text === "" ? {} : (JSON.parse(text) as Record<string, unknown>);
  };
}

/**
 * Creates the live driver.
 * @param token - Vercel access token.
 * @param teamId - Team the throwaway project belongs to; the token's personal account otherwise.
 * @returns The driver.
 */
export function vercelDriver(token: string, teamId: string | undefined): VercelDriver {
  const api = vercelApi(token, teamId);
  let owner: string | undefined = teamId;
  return {
    authenticated: async () => {
      const user = await api("GET", "/v2/user").catch(() => undefined);
      owner ??= (user?.user as { id?: string } | undefined)?.id;
      return user !== undefined;
    },
    createProject: async (name) => {
      const project = await api("POST", "/v11/projects", { name, framework: null });
      const id = String(project.id);
      // The test reads the deployment's own URL, so the throwaway project needs no protection.
      await api("PATCH", `/v9/projects/${id}`, { ssoProtection: null });
      return id;
    },
    setEnv: async (projectId, key, value) => {
      await api("POST", `/v10/projects/${projectId}/env`, {
        key,
        value,
        type: "encrypted",
        target: ["production"],
      });
    },
    deploy: async (projectRoot, projectId) => {
      const child = Bun.spawn(
        ["bunx", VERCEL_TEST_CLI, "deploy", "--prod", "--yes", "--token", token],
        {
          cwd: projectRoot,
          env: { ...process.env, VERCEL_ORG_ID: owner ?? "", VERCEL_PROJECT_ID: projectId },
          stdin: "ignore",
          stdout: "pipe",
          stderr: "inherit",
        },
      );
      const [code, output] = await Promise.all([child.exited, new Response(child.stdout).text()]);
      if (code !== 0) throw new Error(`vercel deploy failed (exit ${code})`);
      return deploymentUrl(output);
    },
    logs: async (projectId) => {
      // `vercel logs` queries the stored runtime records; the streaming REST endpoint can hold its
      // answer for longer than the test waits.
      const child = Bun.spawn(
        [
          "bunx",
          VERCEL_TEST_CLI,
          "logs",
          "--project",
          projectId,
          "--since",
          "30m",
          "--limit",
          "500",
          "--json",
          "--token",
          token,
          ...(teamId === undefined ? [] : ["--scope", teamId]),
        ],
        { stdin: "ignore", stdout: "pipe", stderr: "pipe" },
      );
      const timer = setTimeout(() => child.kill(), LOG_READ_MS);
      const [code, output, errors] = await Promise.all([
        child.exited,
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]).finally(() => clearTimeout(timer));
      if (code !== 0)
        throw new Error(`vercel logs failed (exit ${code}): ${errors.trim().split("\n").at(-1)}`);
      // Newest first; the printer wants the order they happened in.
      return output.trimEnd().split("\n").reverse().join("\n");
    },
    deleteProject: async (projectId) => {
      await api("DELETE", `/v9/projects/${projectId}`);
    },
  };
}

/**
 * Reads the deployment URL from what `vercel deploy` wrote to stdout. The CLI prints the URL
 * inside JSON when stdout is not a terminal, so the last `https://` word carried a trailing
 * `",` and every probe went to a host that does not exist; only the host characters count.
 * @param output - The CLI's stdout.
 * @returns The last URL printed, which is the alias when the deployment has one.
 * @throws Error when the output holds no URL.
 */
export function deploymentUrl(output: string): string {
  const urls = output.match(/https:\/\/[A-Za-z0-9][A-Za-z0-9.-]*[A-Za-z0-9]/gu);
  const url = urls?.at(-1);
  if (url === undefined) throw new Error(`vercel deploy printed no URL: ${output}`);
  return url;
}
