/**
 * A project with `relkit add auth` and the `relkit/database` service it creates on PostgreSQL
 * generates its auth entities, passes `relkit check` on Bun and Node, migrates, and signs up,
 * signs in and reads the session over HTTP on Bun and Node. Needs a local PostgreSQL (skipped
 * otherwise) and `turbo run build --filter=@relkit/cli --filter=@relkit/better-auth`.
 */
import { expect, test as nativeTest } from "bun:test";
import { spawn } from "node:child_process";
import { connect } from "node:net";
import { join, resolve } from "node:path";
import {
  add,
  addTest,
  linkDependencies,
  project,
  registerAddCleanup,
} from "./add-acceptance-fixture.js";
import { runOn } from "./database-runtimes.fixture.js";

registerAddCleanup();
const repository = resolve(import.meta.dir, "../..");
const postgres =
  Bun.spawnSync(["psql", "-h", "localhost", "-d", "postgres", "-Atc", "select 1"], {
    stdout: "ignore",
    stderr: "ignore",
  }).exitCode === 0;
const test = postgres ? addTest : nativeTest.skip;
const credentials = { email: "ada@example.com", password: "a-long-password", name: "Ada" };

/** Generates the project, links its packages and points it at a fresh database. */
async function authProject(database: string) {
  const root = await project("minimal");
  await add(root, ["auth", "--database-dialect", "postgresql", "--no-install"]);
  await linkDependencies(root);
  const env = {
    DATABASE_URL: `postgres://localhost:5432/${database}`,
    BETTER_AUTH_SECRET: "auth-runtime-test-secret-auth-runtime-test-secret",
  };
  return { root, env };
}

/** Runs one CLI command on Node and expects it to pass. */
async function pass(root: string, env: Record<string, string>, args: readonly string[]) {
  const result = await runOn("node", root, [...args], env);
  expect(result.code, `${args.join(" ")}: ${result.stdout}${result.stderr}`).toBe(0);
}

/**
 * Starts the application on one runtime and returns its origin, output and stop function: Bun
 * runs `relkit dev`; Node builds and runs `relkit start` through the built CLI, and `node-dev`
 * runs `relkit dev` through the built CLI on Node.
 */
async function serve(
  runtime: "bun" | "node" | "node-dev",
  root: string,
  env: Record<string, string>,
) {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const command =
    runtime === "bun"
      ? [process.execPath, join(repository, "packages/cli/src/bin.ts"), "dev"]
      : [
          "node",
          join(repository, "packages/cli/dist/bin.js"),
          runtime === "node" ? "start" : "dev",
        ];
  if (runtime === "node") {
    const built = await runOn("node", root, ["build"], env);
    expect(built.code, built.stdout + built.stderr).toBe(0);
  }
  const child = spawn(command[0]!, command.slice(1), {
    cwd: root,
    detached: true,
    env: {
      ...process.env,
      ...env,
      PORT: String(port),
      RELKIT_INSPECTOR_PORT: String(await freePort()),
      BETTER_AUTH_URL: origin,
      RELKIT_BUN_HANDOFF: "0",
      npm_config_user_agent: undefined,
      NODE_ENV: undefined,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const closed = new Promise<void>((done) => child.once("close", () => done()));
  const stop = async () => {
    try {
      process.kill(-child.pid!, "SIGTERM");
    } catch {}
    await Promise.race([closed, Bun.sleep(5_000)]);
  };
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && child.exitCode === null) {
    if (/RELKIT_AUTH_SCHEMA_MISMATCH/u.test(output)) break;
    const ready = await fetch(`${origin}/api/auth/ok`, { signal: AbortSignal.timeout(1_000) })
      .then((response) => response.status === 200)
      .catch(() => false);
    if (ready) break;
    await Bun.sleep(200);
  }
  return { origin, output: () => output, stop };
}

/** Posts JSON to a Better Auth endpoint and returns the status and the session cookie. */
async function post(origin: string, path: string, body: object) {
  const response = await fetch(`${origin}/api/auth/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    text,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}

/** Reads the session the cookie carries. */
async function session(origin: string, cookie: string | undefined) {
  const response = await fetch(`${origin}/api/auth/get-session`, {
    headers: { cookie: cookie ?? "" },
  });
  return (await response.json()) as { user?: { email: string } } | null;
}

/** Signs up when asked, signs in, and reads the session back, on a running server. */
async function signFlow(origin: string, email: string, signUp: boolean) {
  if (signUp) {
    const created = await post(origin, "sign-up/email", { ...credentials, email });
    expect(created.status, created.text).toBe(200);
  }
  const signedIn = await post(origin, "sign-in/email", { email, password: credentials.password });
  expect(signedIn.status, signedIn.text).toBe(200);
  expect((await session(origin, signedIn.cookie))?.user?.email).toBe(email);
  // RK-41: sign-out is a POST with no body and no content type, with and without Content-Length.
  for (const framing of ["", "Content-Length: 0\r\n"]) {
    const answer = await rawSignOut(origin, signedIn.cookie ?? "", framing);
    expect(answer, `sign-out ${JSON.stringify(framing)}`).toMatch(/^HTTP\/1\.1 200 /u);
  }
}

/** Sends `POST /api/auth/sign-out` framed exactly as given and returns the raw answer. */
async function rawSignOut(origin: string, cookie: string, framing: string): Promise<string> {
  const { hostname, port, host } = new URL(origin);
  const socket = connect(Number(port), hostname);
  let raw = "";
  socket.on("data", (chunk: Buffer) => (raw += chunk.toString()));
  socket.write(
    `POST /api/auth/sign-out HTTP/1.1\r\nHost: ${host}\r\nOrigin: ${origin}\r\n` +
      `Cookie: ${cookie}\r\n${framing}Connection: close\r\n\r\n`,
  );
  await new Promise<void>((done) => {
    socket.once("close", () => done());
    socket.once("error", () => done());
    setTimeout(() => socket.destroy(), 5_000);
  });
  return raw;
}

/** Creates a throwaway database, runs the case and drops the database. */
async function withDatabase(run: (database: string) => Promise<void>) {
  const database = `relkit_g23_${process.pid}_${Date.now()}`;
  expect(Bun.spawnSync(["createdb", "-h", "localhost", database]).exitCode).toBe(0);
  try {
    await run(database);
  } finally {
    Bun.spawnSync(["dropdb", "-h", "localhost", "--force", "--if-exists", database]);
  }
}

test(
  "a generated PostgreSQL auth project checks, migrates and signs users in on Bun and Node",
  () =>
    withDatabase(async (database) => {
      const { root, env } = await authProject(database);
      await pass(root, env, ["auth", "generate"]);
      for (const runtime of ["bun", "node"] as const) {
        const check = await runOn(runtime, root, ["check", "--project-root", root], env);
        expect(check.code, `${runtime}: ${check.stdout}${check.stderr}`).toBe(0);
      }
      await pass(root, env, ["db", "migrate", "create", "--name", "auth"]);
      await pass(root, env, ["db", "migrate", "up"]);
      for (const runtime of ["bun", "node", "node-dev"] as const) {
        const server = await serve(runtime, root, env);
        try {
          await signFlow(server.origin, `${runtime}@example.com`, true);
        } catch (cause) {
          throw new Error(`${runtime}: ${String(cause)}\n${server.output()}`);
        } finally {
          await server.stop();
        }
      }
    }),
  240_000,
);

/** Acquires and releases a loopback port. */
async function freePort(): Promise<number> {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = server.port;
  await server.stop(true);
  return port;
}
