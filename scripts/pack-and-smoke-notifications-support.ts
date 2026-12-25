/** Helpers of the packed notification checks: the app's files, its server and a signed-up user. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { runCommand } from "./pack-and-smoke-create-relkit-support.js";

/** One command in the app, printed with its time once it passed. */
export type SmokeStep = (label: string, ...args: string[]) => Promise<void>;

/** What a check needs of the packed fixture. */
export interface SmokeFixture {
  readonly temporary: string;
  readonly projectRoot: string;
  readonly registry: string;
}

/**
 * Runs commands in a folder against the fixture's registry.
 * @param fixture - The packed registry and its temporary folder.
 * @param cwd - The folder the commands run in; the created app when left out.
 * @returns The runner.
 */
export function smokeSteps(
  { registry, temporary, projectRoot }: SmokeFixture,
  cwd = projectRoot,
): SmokeStep {
  return async (label, ...args) => {
    const started = Date.now();
    await runCommand(args, cwd, registry, join(temporary, "notifications-cache"));
    console.log(`passed: ${label} (${Math.round((Date.now() - started) / 1000)} s)`);
  };
}

/**
 * Adds a database, sign-in and the given files to the created app, and migrates it.
 * @param app - App root.
 * @param step - Runs a command in the app.
 * @param registry - The packed registry.
 * @param files - The app's files by path.
 */
export async function addNotificationsApp(
  app: string,
  step: SmokeStep,
  registry: string,
  files: Readonly<Record<string, string>>,
): Promise<void> {
  await addSignIn(step, registry);
  await finishNotificationsApp(app, step, files);
}

/**
 * Adds a database and sign-in to the created app. It sets Better Auth's variables in this process,
 * for the commands and the server.
 * @param step - Runs a command in the app.
 * @param registry - The packed registry.
 */
export async function addSignIn(step: SmokeStep, registry: string): Promise<void> {
  // Made for this run and kept in this process: the app is a throwaway on 127.0.0.1.
  process.env["BETTER_AUTH_SECRET"] = crypto.randomUUID() + crypto.randomUUID();
  process.env["BETTER_AUTH_URL"] = "http://127.0.0.1:3000";
  const relkit = relkitSteps(step);
  await relkit("add", "database");
  // The install is a step of its own, from the packed registry.
  await relkit("add", "auth", "--no-install");
  await step("install sign-in", "install", "--registry", registry);
  await relkit("auth", "generate");
}

/**
 * Writes the given files, creates and applies the migration, and checks the app.
 * @param app - App root.
 * @param step - Runs a command in the app.
 * @param files - The app's files by path.
 */
export async function finishNotificationsApp(
  app: string,
  step: SmokeStep,
  files: Readonly<Record<string, string>>,
): Promise<void> {
  const relkit = relkitSteps(step);
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(app, path)), { recursive: true });
    await writeFile(join(app, path), text);
  }
  await relkit("db", "migrate", "create");
  await relkit("db", "migrate", "up");
  await relkit("check");
  await step("app typecheck", "run", "typecheck");
}

/**
 * Runs the app's own `relkit` commands.
 * @param step - Runs a command in the app.
 * @returns The runner, which takes the command's arguments.
 */
export function relkitSteps(step: SmokeStep): (...args: string[]) => Promise<void> {
  return (...args) => step(`relkit ${args.join(" ")}`, "x", "--no-install", "relkit", ...args);
}

/**
 * Starts the app's built server on a free port, waits up to a minute for its readiness route, and
 * stops it after the work.
 * @param app - App root with a production build.
 * @param command - The runtime and its arguments.
 * @param work - What to do with the ready server's address.
 */
export async function withBuiltServer(
  app: string,
  command: readonly string[],
  work: (base: string) => Promise<void>,
): Promise<void> {
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = probe.port ?? 0;
  await probe.stop(true);
  const base = `http://127.0.0.1:${port}`;
  const child = Bun.spawn([...command, ".relkit/build/server/index.js"], {
    cwd: app,
    env: { ...process.env, NODE_ENV: "production", PORT: String(port), BETTER_AUTH_URL: base },
    stdout: "inherit",
    stderr: "inherit",
  });
  try {
    await untilReady(base, child);
    await work(base);
  } finally {
    child.kill();
    await child.exited;
  }
}

/** Sends JSON to a route as the holder of a cookie. */
export function postJson(url: string, body: unknown, cookie = ""): Promise<Response> {
  const headers = { "content-type": "application/json", origin: new URL(url).origin, cookie };
  return fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
}

/**
 * Signs a new user up.
 * @param base - The server's address.
 * @returns The cookie of the user's session.
 */
export async function signUp(base: string): Promise<string> {
  const signedUp = await postJson(`${base}/api/auth/sign-up/email`, {
    name: "Ada",
    email: `ada-${new URL(base).port}@example.com`,
    password: crypto.randomUUID(),
  });
  return signedUp.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

async function untilReady(base: string, child: Bun.Subprocess): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`The server exited with ${child.exitCode}.`);
    const ready = await fetch(`${base}/_relkit/v1/health/ready`).catch(() => undefined);
    if (ready?.status === 200) return;
    await Bun.sleep(250);
  }
  throw new Error("The server was not ready within 60 seconds.");
}
